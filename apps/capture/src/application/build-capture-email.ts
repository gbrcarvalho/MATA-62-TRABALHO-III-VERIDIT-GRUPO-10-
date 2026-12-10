import { buildCaptureCompletedMessage, type Message } from '@veridit/contracts';
import type { Capture } from '../domain/capture.entity.js';
import { CaptureType } from '../domain/enums.js';

export function buildCaptureEmail(capture: Capture): Message {
  const artifact = capture.artifacts[0];

  return buildCaptureCompletedMessage({
    name: capture.userName,
    email: capture.userEmail,
    kind: capture.type === CaptureType.SCREENSHOT ? 'SCREENSHOT' : 'VIDEO',
    title: capture.title,
    url: capture.url,
    startedAt: capture.startedAt,
    finishedAt: capture.finishedAt ?? new Date(),
    recordId: capture.id,
    artifact: artifact
      ? { name: artifact.name, size: artifact.size, sha256: artifact.sha256 }
      : undefined,
  });
}
