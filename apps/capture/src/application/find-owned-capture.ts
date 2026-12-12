import type { Capture } from '../domain/capture.entity.js';
import { CaptureNotFound } from '../domain/errors.js';
import type { CaptureRepository } from '../domain/ports/capture.repository.js';

export async function findOwnedCapture(
  captures: CaptureRepository,
  userId: string,
  captureId: string,
): Promise<Capture> {
  const capture = await captures.findById(captureId);

  if (!capture || capture.userId !== userId) {
    throw new CaptureNotFound(captureId);
  }

  return capture;
}
