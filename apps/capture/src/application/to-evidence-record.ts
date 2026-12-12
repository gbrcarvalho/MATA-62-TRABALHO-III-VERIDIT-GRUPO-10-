import type { Capture } from '../domain/capture.entity.js';
import { CaptureType } from '../domain/enums.js';
import {
  RECORD_STATUS,
  type EvidenceRecord,
  type RecordStatus,
} from '../domain/ports/record-store.js';

export function toEvidenceRecord(
  capture: Capture,
  status: RecordStatus,
  finishedAt?: Date,
): EvidenceRecord {
  const isImage = capture.type === CaptureType.SCREENSHOT;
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
    dataType: [isImage ? 'IMAGE' : 'VIDEO'],
    nOfImages: isImage ? 1 : 0,
    nOfVideos: isImage ? 0 : 1,
  };
}
