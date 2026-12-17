import { Injectable } from '@nestjs/common';
import {
  ArtifactHasher,
  IntegrityError,
  ManifestSigner,
  TimestampProvider,
  sealArtifacts,
} from '@veridit/integrity';
import type { Capture } from '../domain/capture.entity.js';
import { CaptureStatus, CreditState } from '../domain/enums.js';
import {
  CaptureEngineError,
  EmptyCapture,
  IntegritySealError,
  InvalidCaptureTransition,
  RecordsUnavailable,
} from '../domain/errors.js';
import type { CapturedArtifact } from '../domain/ports/capture-engine.js';
import { CaptureEngine } from '../domain/ports/capture-engine.js';
import { CaptureRepository } from '../domain/ports/capture.repository.js';
import { ArtifactStorage } from '../domain/ports/artifact-storage.js';
import { CreditsGateway } from '../domain/ports/credits.gateway.js';
import { RECORD_STATUS, RecordStore } from '../domain/ports/record-store.js';
import { EmailQueuePublisher } from '@veridit/messaging';
import { buildCaptureEmail } from './build-capture-email.js';
import { commitReservation } from './credit-settlement.js';
import { errorMessage } from './error-message.js';
import { findOwnedCapture } from './find-owned-capture.js';
import { InterruptCaptureService } from './interrupt-capture.service.js';
import { syncRecord } from './record-sync.js';

export const VIDEO_ARTIFACT_NAME = 'capture.webm';
export const EMPTY_CAPTURE_REASON = 'Captura sem artefatos para concluir';

@Injectable()
export class CompleteCaptureService {
  constructor(
    private readonly captures: CaptureRepository,
    private readonly engine: CaptureEngine,
    private readonly storage: ArtifactStorage,
    private readonly credits: CreditsGateway,
    private readonly records: RecordStore,
    private readonly email: EmailQueuePublisher,
    private readonly signer: ManifestSigner,
    private readonly hasher: ArtifactHasher,
    private readonly timestamps: TimestampProvider,
    private readonly interruptCapture: InterruptCaptureService,
  ) {}

  async execute(userId: string, captureId: string): Promise<Capture> {
    const capture = await findOwnedCapture(this.captures, userId, captureId);

    switch (capture.status) {
      case CaptureStatus.COMPLETED:
        return capture;
      case CaptureStatus.INTERRUPTED:
        throw new InvalidCaptureTransition(CaptureStatus.INTERRUPTED, CaptureStatus.COMPLETED);
      case CaptureStatus.RESERVED:
        await this.interruptCapture.interrupt(capture, EMPTY_CAPTURE_REASON);
        throw new EmptyCapture(capture.id);
      case CaptureStatus.CAPTURING:
      case CaptureStatus.SEALING:
        return this.finish(capture);
    }
  }

  async finish(capture: Capture): Promise<Capture> {
    if (!capture.manifest) {
      const artifacts = await this.collectArtifacts(capture);

      if (artifacts.length === 0) {
        await this.interruptCapture.interrupt(capture, EMPTY_CAPTURE_REASON);
        throw new EmptyCapture(capture.id);
      }

      await this.seal(capture, artifacts);
    }

    const finishedAt = this.timestamps.now();
    const recorded = await syncRecord(this.records, capture, RECORD_STATUS.COMPLETED, finishedAt);

    if (!recorded) {
      await this.captures.save(capture);
      throw new RecordsUnavailable();
    }

    await this.settleCommit(capture);
    capture.markCompleted(finishedAt);
    await this.notifyCompletion(capture);
    await this.captures.save(capture);

    return capture;
  }

  private async notifyCompletion(capture: Capture): Promise<void> {
    try {
      await this.email.publish(buildCaptureEmail(capture));
      capture.addEvent({ type: 'EMAIL_QUEUED' });
    } catch (error) {
      capture.addEvent({
        type: 'ERROR',
        message: `E-mail não enfileirado: ${errorMessage(error)}`,
      });
    }
  }

  private async collectArtifacts(capture: Capture): Promise<CapturedArtifact[]> {
    const artifacts: CapturedArtifact[] = [];

    for (const artifact of capture.artifacts) {
      const bytes = await this.storage.read(capture.id, artifact.name);
      artifacts.push({ name: artifact.name, mimeType: artifact.mimeType, bytes });
    }

    const session = this.engine.getSession(capture.id);

    if (session) {
      try {
        const video = await session.close();

        if (video) {
          artifacts.push({
            name: VIDEO_ARTIFACT_NAME,
            mimeType: video.mimeType,
            bytes: video.bytes,
          });
        }
      } catch (error) {
        const message = errorMessage(error);
        await this.interruptCapture.interrupt(capture, message);
        throw new CaptureEngineError(message);
      }
    }

    return artifacts;
  }

  private async seal(capture: Capture, artifacts: CapturedArtifact[]): Promise<void> {
    if (capture.status === CaptureStatus.CAPTURING) {
      capture.markSealing();
      await this.captures.save(capture);
    }

    try {
      const manifest = sealArtifacts({
        captureId: capture.id,
        userId: capture.userId,
        artifacts,
        timestamp: this.timestamps.now(),
        hasher: this.hasher,
        signer: this.signer,
        ...(capture.videoMarkers ? { video: capture.videoMarkers } : {}),
      });

      for (const artifact of artifacts) {
        await this.storage.put(capture.id, artifact);
      }

      capture.sealAll(manifest);
      await this.captures.save(capture);
    } catch (error) {
      await this.interruptCapture.interrupt(capture, errorMessage(error));

      if (error instanceof IntegrityError) {
        throw new IntegritySealError(error.message);
      }

      throw error;
    }
  }

  private async settleCommit(capture: Capture): Promise<void> {
    const pending =
      capture.creditState === CreditState.RESERVED ||
      capture.creditState === CreditState.COMMIT_PENDING;

    if (!pending) return;

    await commitReservation(this.credits, capture);
  }
}
