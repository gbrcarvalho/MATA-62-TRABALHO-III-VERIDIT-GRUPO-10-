import { Injectable } from '@nestjs/common';
import { CaptureStatus } from '../domain/enums.js';
import { CaptureRepository } from '../domain/ports/capture.repository.js';
import { RECORD_STATUS, RecordStore } from '../domain/ports/record-store.js';
import { syncRecord } from './record-sync.js';

@Injectable()
export class ReconcileRecordsService {
  constructor(
    private readonly captures: CaptureRepository,
    private readonly records: RecordStore,
  ) {}

  async execute(): Promise<number> {
    let synced = 0;

    for (const capture of await this.captures.findAll()) {
      if (capture.recordSynced || capture.status !== CaptureStatus.INTERRUPTED) continue;

      if (await syncRecord(this.records, capture, RECORD_STATUS.FAILED, capture.finishedAt)) {
        synced += 1;
      }

      await this.captures.save(capture);
    }

    return synced;
  }
}
