import { Injectable } from '@nestjs/common';
import { ArtifactHasher, type SealedArtifact, TimestampProvider } from '@veridit/integrity';
import type { Capture } from '../domain/capture.entity.js';
import { CaptureStatus } from '../domain/enums.js';
import {
  CaptureSessionNotFound,
  InvalidCaptureTransition,
} from '../domain/errors.js';
import type { CapturedArtifact } from '../domain/ports/capture-engine.js';
import { CaptureEngine } from '../domain/ports/capture-engine.js';
import { CaptureRepository } from '../domain/ports/capture.repository.js';
import { ArtifactStorage } from '../domain/ports/artifact-storage.js';
import { findOwnedCapture } from './find-owned-capture.js';

@Injectable()
export class CaptureScreenshotService {
  constructor(
    private readonly captures: CaptureRepository,
    private readonly engine: CaptureEngine,
    private readonly storage: ArtifactStorage,
    private readonly hasher: ArtifactHasher,
    private readonly timestamps: TimestampProvider,
  ) {}

  async execute(userId: string, captureId: string): Promise<SealedArtifact> {
    const capture = await findOwnedCapture(this.captures, userId, captureId);

    if (capture.status !== CaptureStatus.CAPTURING) {
      throw new InvalidCaptureTransition(capture.status, CaptureStatus.CAPTURING);
    }

    const session = this.engine.getSession(captureId);

    if (!session) throw new CaptureSessionNotFound(captureId);

    const media = await session.screenshot();
    const artifact: CapturedArtifact = {
      name: nextScreenshotName(capture),
      mimeType: media.mimeType,
      bytes: media.bytes,
    };
    const sealedAt = this.timestamps.now().toISOString();

    await this.storage.put(captureId, artifact);
    capture.addArtifact({
      name: artifact.name,
      mimeType: artifact.mimeType,
      size: artifact.bytes.length,
      sha256: this.hasher.hash(artifact.bytes),
      sealedAt,
    });
    await this.captures.save(capture);

    return capture.artifacts[capture.artifacts.length - 1];
  }
}

export function nextScreenshotName(capture: Capture): string {
  const images = capture.artifacts.filter((artifact) => artifact.mimeType.startsWith('image/'));
  let index = images.length + 1;

  while (capture.artifacts.some((artifact) => artifact.name === screenshotName(index))) {
    index += 1;
  }

  return screenshotName(index);
}

function screenshotName(index: number): string {
  return `screenshot-${String(index).padStart(3, '0')}.png`;
}
