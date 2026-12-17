import { Injectable } from '@nestjs/common';
import { ArtifactNotFound } from '../domain/errors.js';
import { ArtifactStorage } from '../domain/ports/artifact-storage.js';
import { CaptureRepository } from '../domain/ports/capture.repository.js';
import { findOwnedCapture } from './find-owned-capture.js';

export type CaptureArtifactFile = {
  bytes: Buffer;
  mimeType: string;
};

@Injectable()
export class GetCaptureArtifactService {
  constructor(
    private readonly captures: CaptureRepository,
    private readonly storage: ArtifactStorage,
  ) {}

  async execute(
    userId: string,
    captureId: string,
    name?: string,
  ): Promise<CaptureArtifactFile> {
    const capture = await findOwnedCapture(this.captures, userId, captureId);
    const artifact = name
      ? capture.artifacts.find((item) => item.name === name)
      : capture.artifacts.find((item) => item.mimeType.startsWith('image/'));

    if (!artifact) throw new ArtifactNotFound(captureId);

    const bytes = await this.storage.read(capture.id, artifact.name);

    return { bytes, mimeType: artifact.mimeType };
  }
}
