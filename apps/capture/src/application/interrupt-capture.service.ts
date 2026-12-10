import { Injectable } from '@nestjs/common';
import type { Capture } from '../domain/capture.entity.js';
import { CaptureStatus, CaptureType, CreditState } from '../domain/enums.js';
import {
  CreditReservationAlreadySettled,
  CreditReservationNotFound,
  InvalidCaptureTransition,
} from '../domain/errors.js';
import { CaptureEngine } from '../domain/ports/capture-engine.js';
import { CaptureRepository } from '../domain/ports/capture.repository.js';
import { CreditsGateway } from '../domain/ports/credits.gateway.js';
import { RECORD_STATUS, RecordStore } from '../domain/ports/record-store.js';
import { errorMessage } from './error-message.js';
import { findOwnedCapture } from './find-owned-capture.js';
import { syncRecord } from './record-sync.js';

export const USER_INTERRUPTION_REASON = 'Interrompida pelo usuário';

@Injectable()
export class InterruptCaptureService {
  constructor(
    private readonly captures: CaptureRepository,
    private readonly engine: CaptureEngine,
    private readonly credits: CreditsGateway,
    private readonly records: RecordStore,
  ) {}

  async execute(userId: string, captureId: string): Promise<Capture> {
    const capture = await findOwnedCapture(this.captures, userId, captureId);

    if (capture.status === CaptureStatus.INTERRUPTED) return capture;

    if (capture.status === CaptureStatus.COMPLETED) {
      throw new InvalidCaptureTransition(CaptureStatus.COMPLETED, CaptureStatus.INTERRUPTED);
    }

    return this.interrupt(capture, USER_INTERRUPTION_REASON);
  }

  async interrupt(capture: Capture, reason: string): Promise<Capture> {
    if (capture.status === CaptureStatus.INTERRUPTED) return capture;

    await this.abortVideo(capture);
    capture.markInterrupted(reason);
    await this.settleRelease(capture);
    await syncRecord(this.records, capture, RECORD_STATUS.FAILED, capture.finishedAt);
    await this.captures.save(capture);

    return capture;
  }

  private async abortVideo(capture: Capture): Promise<void> {
    if (capture.type !== CaptureType.VIDEO || capture.status !== CaptureStatus.CAPTURING) return;

    try {
      await this.engine.abortVideo(capture.id);
    } catch (error) {
      capture.addEvent({ type: 'ERROR', message: errorMessage(error) });
    }
  }

  private async settleRelease(capture: Capture): Promise<void> {
    if (capture.creditState !== CreditState.RESERVED || !capture.reservationId) return;

    try {
      await this.credits.release(capture.userId, capture.reservationId);
      capture.markCreditReleased();
    } catch (error) {
      if (
        error instanceof CreditReservationNotFound ||
        error instanceof CreditReservationAlreadySettled
      ) {
        capture.markCreditUnsettled(errorMessage(error));
      } else {
        capture.markReleasePending(errorMessage(error));
      }
    }
  }
}
