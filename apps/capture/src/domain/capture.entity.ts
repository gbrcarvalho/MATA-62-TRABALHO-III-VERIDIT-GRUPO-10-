import type { IntegrityManifest, SealedArtifact } from '@veridit/integrity';
import type { CaptureEvent, CaptureEventType } from './capture-event.js';
import { CaptureStatus, CaptureType, CreditState } from './enums.js';
import { InvalidCaptureTransition } from './errors.js';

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
  finishedAt?: string;
  reservationId?: string;
  creditState: CreditState;
  artifacts: SealedArtifact[];
  manifest?: IntegrityManifest;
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
    private _finishedAt: Date | undefined,
    private _reservationId: string | undefined,
    private _creditState: CreditState,
    private _artifacts: SealedArtifact[],
    private _manifest: IntegrityManifest | undefined,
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
      CreditState.NONE,
      [],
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
      snapshot.finishedAt ? new Date(snapshot.finishedAt) : undefined,
      snapshot.reservationId,
      snapshot.creditState,
      snapshot.artifacts.map((artifact) => ({ ...artifact })),
      snapshot.manifest,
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

  markCapturing(): void {
    this.moveStatus(CaptureStatus.CAPTURING);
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

  sealArtifact(artifact: SealedArtifact, manifest: IntegrityManifest): void {
    this._artifacts = [...this._artifacts, { ...artifact }];
    this._manifest = manifest;
    this.addEvent({ type: 'ARTIFACT_SEALED', message: artifact.name });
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
      finishedAt: this._finishedAt?.toISOString(),
      reservationId: this._reservationId,
      creditState: this._creditState,
      artifacts: this.artifacts,
      manifest: this._manifest,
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
