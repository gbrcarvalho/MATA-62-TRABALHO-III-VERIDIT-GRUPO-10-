import type { Capture } from '../domain/capture.entity.js';
import type { RecordStatus, RecordStore } from '../domain/ports/record-store.js';
import { errorMessage } from './error-message.js';
import { toEvidenceRecord } from './to-evidence-record.js';

export async function syncRecord(
  records: RecordStore,
  capture: Capture,
  status: RecordStatus,
  finishedAt?: Date,
): Promise<boolean> {
  try {
    await records.save(toEvidenceRecord(capture, status, finishedAt));
    capture.markRecordSynced();
    return true;
  } catch (error) {
    capture.markRecordSyncFailed(errorMessage(error));
    return false;
  }
}
