import type { Capture } from '../domain/capture.entity.js';
import { CaptureType } from '../domain/enums.js';
import {
  RECORD_STATUS,
  type EvidenceRecord,
  type RecordDataType,
  type RecordStatus,
} from '../domain/ports/record-store.js';

export function toEvidenceRecord(
  capture: Capture,
  status: RecordStatus,
  finishedAt?: Date,
): EvidenceRecord {
  const images = capture.artifacts.filter((artifact) => artifact.mimeType.startsWith('image/'));
  const videos = capture.artifacts.filter((artifact) => artifact.mimeType.startsWith('video/'));
  const dataType: RecordDataType[] = [];

  if (images.length > 0) dataType.push('IMAGE');
  if (videos.length > 0) dataType.push('VIDEO');
  if (dataType.length === 0) {
    dataType.push(capture.type === CaptureType.SCREENSHOT ? 'IMAGE' : 'VIDEO');
  }

  const end =
    status === RECORD_STATUS.IN_PROGRESS
      ? ''
      : (finishedAt ?? capture.finishedAt ?? new Date()).toISOString();

  return {
    recordId: capture.id,
    userId: capture.userId,
    title: capture.title,
    startedAt: capture.startedAt.toISOString(),
    finishedAt: end,
    status,
    dataType,
    nOfImages: images.length,
    nOfVideos: videos.length,
  };
}
