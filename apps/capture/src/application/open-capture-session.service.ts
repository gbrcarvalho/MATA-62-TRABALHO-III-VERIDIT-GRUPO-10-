import { Injectable } from '@nestjs/common';
import { CaptureStatus } from '../domain/enums.js';
import { InvalidCaptureTransition } from '../domain/errors.js';
import { CaptureEngine } from '../domain/ports/capture-engine.js';
import { CaptureRepository } from '../domain/ports/capture.repository.js';
import type { RemoteBrowserSession } from '../domain/ports/remote-browser-session.js';
import { findOwnedCapture } from './find-owned-capture.js';

@Injectable()
export class OpenCaptureSessionService {
  constructor(
    private readonly captures: CaptureRepository,
    private readonly engine: CaptureEngine,
  ) {}

  async execute(userId: string, captureId: string): Promise<RemoteBrowserSession> {
    const capture = await findOwnedCapture(this.captures, userId, captureId);

    if (capture.isTerminal()) {
      throw new InvalidCaptureTransition(capture.status, CaptureStatus.CAPTURING);
    }

    const existing = this.engine.getSession(captureId);

    if (existing) {
      if (capture.status === CaptureStatus.RESERVED) {
        capture.markCapturing(existing.startedAt);
        await this.captures.save(capture);
      }

      return existing;
    }

    if (capture.status === CaptureStatus.SEALING) {
      throw new InvalidCaptureTransition(capture.status, CaptureStatus.CAPTURING);
    }

    const session = await this.engine.openSession(captureId, capture.url);

    if (capture.status === CaptureStatus.RESERVED) {
      capture.markCapturing(session.startedAt);
      await this.captures.save(capture);
    }

    return session;
  }
}
