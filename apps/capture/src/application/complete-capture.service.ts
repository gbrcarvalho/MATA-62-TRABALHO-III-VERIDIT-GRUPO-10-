import { Injectable } from '@nestjs/common';
import {
  ArtifactHasher,
  IntegrityError,
  ManifestSigner,
  TimestampProvider,
  sealArtifacts,
} from '@veridit/integrity';
import type { Capture } from '../domain/capture.entity.js';
import { CaptureStatus, CaptureType, CreditState } from '../domain/enums.js';
import {
  CaptureEngineError,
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
        throw new InvalidCaptureTransition(CaptureStatus.RESERVED, CaptureStatus.COMPLETED);
      case CaptureStatus.CAPTURING:
        return capture.type === CaptureType.VIDEO
          ? this.stopVideoAndFinish(capture)
          : this.finish(capture);
      case CaptureStatus.SEALING:
        return this.finish(capture);
    }
  }

  async finish(capture: Capture, artifact?: CapturedArtifact): Promise<Capture> {
    if (!capture.manifest) {
      if (!artifact) {
        await this.interruptCapture.interrupt(capture, 'Artefato ausente na selagem');
        throw new IntegritySealError('Captura sem artefato para selar');
      }

      await this.seal(capture, artifact);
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

  private async stopVideoAndFinish(capture: Capture): Promise<Capture> {
    let artifact: CapturedArtifact;

    try {
      artifact = await this.engine.stopVideo(capture.id);
    } catch (error) {
      const message = errorMessage(error);
      await this.interruptCapture.interrupt(capture, message);
      throw new CaptureEngineError(message);
    }

    return this.finish(capture, artifact);
  }

  private async seal(capture: Capture, artifact: CapturedArtifact): Promise<void> {
    if (capture.status === CaptureStatus.CAPTURING) {
      capture.markSealing();
      await this.captures.save(capture);
    }

    try {
      const manifest = sealArtifacts({
        captureId: capture.id,
        userId: capture.userId,
        artifacts: [artifact],
        timestamp: this.timestamps.now(),
        hasher: this.hasher,
        signer: this.signer,
      });

      await this.storage.put(capture.id, artifact);
      capture.sealArtifact(manifest.artifacts[0], manifest);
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
