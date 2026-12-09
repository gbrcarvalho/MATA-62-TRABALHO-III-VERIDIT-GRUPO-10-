import { Injectable } from '@nestjs/common';
import type { EvidenceRecord } from '../domain/evidence-record.js';
import { RecordNotFound } from '../domain/errors.js';
import { RecordsRepository } from '../domain/ports/records.repository.js';

@Injectable()
export class GetRecordDetailService {
  constructor(private readonly records: RecordsRepository) {}

  async execute(userId: string, recordId: string): Promise<EvidenceRecord> {
    const record = await this.records.findByIdAndUser(recordId, userId);
    if (!record) throw new RecordNotFound(recordId);
    return record;
  }
}
