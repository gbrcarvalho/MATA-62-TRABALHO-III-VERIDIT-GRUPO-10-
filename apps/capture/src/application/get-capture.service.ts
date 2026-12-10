import { Injectable } from '@nestjs/common';
import type { Capture } from '../domain/capture.entity.js';
import { CaptureRepository } from '../domain/ports/capture.repository.js';
import { findOwnedCapture } from './find-owned-capture.js';

@Injectable()
export class GetCaptureService {
  constructor(private readonly captures: CaptureRepository) {}

  execute(userId: string, captureId: string): Promise<Capture> {
    return findOwnedCapture(this.captures, userId, captureId);
  }
}
