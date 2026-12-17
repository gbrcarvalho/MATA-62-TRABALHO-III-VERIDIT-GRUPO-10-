import { Injectable } from '@nestjs/common';
import type { Capture } from '../domain/capture.entity.js';
import { CaptureStatus } from '../domain/enums.js';
import {
  CaptureSessionNotFound,
  InvalidCaptureTransition,
} from '../domain/errors.js';
import { CaptureEngine } from '../domain/ports/capture-engine.js';
import { CaptureRepository } from '../domain/ports/capture.repository.js';
import { findOwnedCapture } from './find-owned-capture.js';

@Injectable()
export class StartRecordingService {
  constructor(
    private readonly captures: CaptureRepository,
    private readonly engine: CaptureEngine,
  ) {}

  async execute(userId: string, captureId: string): Promise<Capture> {
    const capture = await findOwnedCapture(this.captures, userId, captureId);

    if (capture.status !== CaptureStatus.CAPTURING) {
      throw new InvalidCaptureTransition(capture.status, CaptureStatus.CAPTURING);
    }

    const session = this.engine.getSession(captureId);

    if (!session) throw new CaptureSessionNotFound(captureId);

    capture.markRecordingStarted(session.elapsedMs());
    await this.captures.save(capture);

    return capture;
  }
}
