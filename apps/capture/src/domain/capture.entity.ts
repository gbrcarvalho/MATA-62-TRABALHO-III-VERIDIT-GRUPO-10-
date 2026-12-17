import type { IntegrityManifest, SealedArtifact } from '@veridit/integrity';
import type { CaptureEvent, CaptureEventType } from './capture-event.js';
import { CaptureStatus, CaptureType, CreditState } from './enums.js';
import { InvalidCaptureTransition, InvalidRecordingTransition } from './errors.js';

export type VideoMarkers = {
  startMs: number;
  endMs?: number;
};

export type CreateCaptureInput = {
  id: string;
  userId: string;
  userEmail: string;
  userName: string;
  title: string;
  url: string;
  type: CaptureType;
  startedAt?: Date;
};

export type CaptureSnapshot = {
  id: string;
  userId: string;
  userEmail: string;
  userName: string;
  title: string;
  url: string;
  type: CaptureType;
  status: CaptureStatus;
  startedAt: string;
  sessionStartedAt?: string;
  finishedAt?: string;
  reservationId?: string;
  creditState: CreditState;
  artifacts: SealedArtifact[];
  manifest?: IntegrityManifest;
  videoMarkers?: VideoMarkers;
  recordSynced: boolean;
  events: CaptureEvent[];
  failureReason?: string;
};

const STATUS_TRANSITIONS: Record<CaptureStatus, CaptureStatus[]> = {
  [CaptureStatus.RESERVED]: [CaptureStatus.CAPTURING, CaptureStatus.INTERRUPTED],
  [CaptureStatus.CAPTURING]: [CaptureStatus.SEALING, CaptureStatus.INTERRUPTED],
  [CaptureStatus.SEALING]: [CaptureStatus.COMPLETED, CaptureStatus.INTERRUPTED],
  [CaptureStatus.COMPLETED]: [],
  [CaptureStatus.INTERRUPTED]: [],
};

const CREDIT_TRANSITIONS: Record<CreditState, CreditState[]> = {
  [CreditState.NONE]: [CreditState.RESERVED],
  [CreditState.RESERVED]: [
    CreditState.COMMITTED,
    CreditState.COMMIT_PENDING,
    CreditState.RELEASED,
    CreditState.RELEASE_PENDING,
    CreditState.UNSETTLED,
  ],
  [CreditState.COMMIT_PENDING]: [
    CreditState.COMMIT_PENDING,
    CreditState.COMMITTED,
    CreditState.UNSETTLED,
  ],
  [CreditState.RELEASE_PENDING]: [
    CreditState.RELEASE_PENDING,
    CreditState.RELEASED,
    CreditState.UNSETTLED,
  ],
  [CreditState.COMMITTED]: [],
  [CreditState.RELEASED]: [],
  [CreditState.UNSETTLED]: [],
};

export class Capture {
  private constructor(
    readonly id: string,
    readonly userId: string,
    readonly userEmail: string,
    readonly userName: string,
    readonly title: string,
    readonly url: string,
    readonly type: CaptureType,
    private _status: CaptureStatus,
    readonly startedAt: Date,
    private _sessionStartedAt: Date | undefined,
    private _finishedAt: Date | undefined,
    private _reservationId: string | undefined,
    private _creditState: CreditState,
    private _artifacts: SealedArtifact[],
    private _manifest: IntegrityManifest | undefined,
    private _videoMarkers: VideoMarkers | undefined,
    private _recordSynced: boolean,
    private _events: CaptureEvent[],
    private _failureReason: string | undefined,
  ) {}

  static create(input: CreateCaptureInput): Capture {
    const capture = new Capture(
      input.id,
      input.userId,
      input.userEmail,
      input.userName,
      input.title,
      input.url,
      input.type,
      CaptureStatus.RESERVED,
      input.startedAt ?? new Date(),
      undefined,
      undefined,
      undefined,
      CreditState.NONE,
      [],
      undefined,
      undefined,
      false,
      [],
      undefined,
    );

    capture.addEvent({
      type: 'STATUS_CHANGED',
      to: CaptureStatus.RESERVED,
      message: 'Captura criada',
    });

    return capture;
  }

  static fromSnapshot(snapshot: CaptureSnapshot): Capture {
    return new Capture(
      snapshot.id,
      snapshot.userId,
      snapshot.userEmail,
      snapshot.userName,
      snapshot.title,
      snapshot.url,
      snapshot.type,
      snapshot.status,
      new Date(snapshot.startedAt),
      snapshot.sessionStartedAt ? new Date(snapshot.sessionStartedAt) : undefined,
      snapshot.finishedAt ? new Date(snapshot.finishedAt) : undefined,
      snapshot.reservationId,
      snapshot.creditState,
      snapshot.artifacts.map((artifact) => ({ ...artifact })),
      snapshot.manifest,
      snapshot.videoMarkers ? { ...snapshot.videoMarkers } : undefined,
      snapshot.recordSynced,
      snapshot.events.map((event) => ({ ...event })),
      snapshot.failureReason,
    );
  }

  get status(): CaptureStatus {
    return this._status;
  }

  get finishedAt(): Date | undefined {
    return this._finishedAt;
  }

  get sessionStartedAt(): Date | undefined {
    return this._sessionStartedAt;
  }

  get reservationId(): string | undefined {
    return this._reservationId;
  }

  get creditState(): CreditState {
    return this._creditState;
  }

  get artifacts(): SealedArtifact[] {
    return this._artifacts.map((artifact) => ({ ...artifact }));
  }

  get manifest(): IntegrityManifest | undefined {
    return this._manifest;
  }

  get videoMarkers(): VideoMarkers | undefined {
    return this._videoMarkers ? { ...this._videoMarkers } : undefined;
  }

  get hasArtifacts(): boolean {
    return this._artifacts.length > 0;
  }

  get recordSynced(): boolean {
    return this._recordSynced;
  }

  get events(): CaptureEvent[] {
    return this._events.map((event) => ({ ...event }));
  }

  get failureReason(): string | undefined {
    return this._failureReason;
  }

  reserve(reservationId: string): void {
    if (this._creditState !== CreditState.NONE) {
      throw new InvalidCaptureTransition(this._creditState, CreditState.RESERVED);
    }

    this.moveCredit(CreditState.RESERVED, 'CREDIT_RESERVED', `Reserva ${reservationId}`);
    this._reservationId = reservationId;
  }

  markCapturing(at: Date = new Date()): void {
    if (this._status === CaptureStatus.CAPTURING) return;

    this.moveStatus(CaptureStatus.CAPTURING);
    this._sessionStartedAt = at;
  }

  markSealing(): void {
    this.moveStatus(CaptureStatus.SEALING);
  }

  markCompleted(finishedAt: Date = new Date()): void {
    this.moveStatus(CaptureStatus.COMPLETED);
    this._finishedAt = finishedAt;
  }

  markInterrupted(reason: string): void {
    if (this._status === CaptureStatus.INTERRUPTED) return;

    this.moveStatus(CaptureStatus.INTERRUPTED, reason);
    this._failureReason = reason;
    this._finishedAt = new Date();
  }

  addArtifact(artifact: SealedArtifact): void {
    if (this._artifacts.some((item) => item.name === artifact.name)) {
      throw new InvalidRecordingTransition(`Artefato já adicionado: ${artifact.name}`);
    }

    this._artifacts = [...this._artifacts, { ...artifact }];
    this.addEvent({ type: 'ARTIFACT_ADDED', message: artifact.name });
  }

  sealAll(manifest: IntegrityManifest): void {
    this._artifacts = manifest.artifacts.map((artifact) => ({ ...artifact }));
    this._manifest = manifest;

    for (const artifact of manifest.artifacts) {
      this.addEvent({ type: 'ARTIFACT_SEALED', message: artifact.name });
    }
  }

  markRecordingStarted(startMs: number): void {
    if (this._videoMarkers) {
      if (this._videoMarkers.endMs === undefined) return;
      throw new InvalidRecordingTransition('A gravação deste registro já foi encerrada');
    }

    this._videoMarkers = { startMs: Math.max(0, Math.round(startMs)) };
    this.addEvent({ type: 'RECORDING_STARTED', message: `${this._videoMarkers.startMs}ms` });
  }

  markRecordingStopped(endMs: number): void {
    if (!this._videoMarkers) {
      throw new InvalidRecordingTransition('A gravação ainda não foi iniciada');
    }

    if (this._videoMarkers.endMs !== undefined) return;

    this._videoMarkers = {
      ...this._videoMarkers,
      endMs: Math.max(this._videoMarkers.startMs, Math.round(endMs)),
    };
    this.addEvent({ type: 'RECORDING_STOPPED', message: `${this._videoMarkers.endMs}ms` });
  }

  markCreditCommitted(): void {
    this.moveCredit(CreditState.COMMITTED, 'CREDIT_COMMITTED');
  }

  markCommitPending(reason: string): void {
    this.moveCredit(CreditState.COMMIT_PENDING, 'CREDIT_COMMIT_FAILED', reason);
  }

  markCreditReleased(): void {
    this.moveCredit(CreditState.RELEASED, 'CREDIT_RELEASED');
  }

  markReleasePending(reason: string): void {
    this.moveCredit(CreditState.RELEASE_PENDING, 'CREDIT_RELEASE_FAILED', reason);
  }

  markCreditUnsettled(reason: string): void {
    this.moveCredit(CreditState.UNSETTLED, 'CREDIT_UNSETTLED', reason);
  }

  markRecordSynced(): void {
    this._recordSynced = true;
    this.addEvent({ type: 'RECORD_WRITTEN' });
  }

  markRecordSyncFailed(reason: string): void {
    this._recordSynced = false;
    this.addEvent({ type: 'RECORD_SYNC_FAILED', message: reason });
  }

  addEvent(event: Omit<CaptureEvent, 'at'>): void {
    this._events.push({ at: new Date().toISOString(), ...event });
  }

  isTerminal(): boolean {
    return this._status === CaptureStatus.COMPLETED || this._status === CaptureStatus.INTERRUPTED;
  }

  toSnapshot(): CaptureSnapshot {
    return {
      id: this.id,
      userId: this.userId,
      userEmail: this.userEmail,
      userName: this.userName,
      title: this.title,
      url: this.url,
      type: this.type,
      status: this._status,
      startedAt: this.startedAt.toISOString(),
      sessionStartedAt: this._sessionStartedAt?.toISOString(),
      finishedAt: this._finishedAt?.toISOString(),
      reservationId: this._reservationId,
      creditState: this._creditState,
      artifacts: this.artifacts,
      manifest: this._manifest,
      videoMarkers: this.videoMarkers,
      recordSynced: this._recordSynced,
      events: this.events,
      failureReason: this._failureReason,
    };
  }

  private moveStatus(next: CaptureStatus, message?: string): void {
    if (this._status === next) return;

    if (!STATUS_TRANSITIONS[this._status].includes(next)) {
      throw new InvalidCaptureTransition(this._status, next);
    }

    const from = this._status;
    this._status = next;
    this._events.push({
      at: new Date().toISOString(),
      type: 'STATUS_CHANGED',
      from,
      to: next,
      message,
    });
  }

  private moveCredit(next: CreditState, eventType: CaptureEventType, message?: string): void {
    if (this._creditState !== next && !CREDIT_TRANSITIONS[this._creditState].includes(next)) {
      throw new InvalidCaptureTransition(this._creditState, next);
    }

    this._creditState = next;
    this.addEvent({ type: eventType, message });
  }
}
