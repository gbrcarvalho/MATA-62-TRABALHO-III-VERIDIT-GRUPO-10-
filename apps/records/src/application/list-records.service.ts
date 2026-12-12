import { Injectable } from '@nestjs/common';
import type { EvidenceRecord } from '../domain/evidence-record.js';
import type { ListRecordsQuery } from '../domain/list-records.query.js';
import type { Page } from '../domain/page.js';
import { RecordsRepository } from '../domain/ports/records.repository.js';

@Injectable()
export class ListRecordsService {
  constructor(private readonly records: RecordsRepository) {}

  async execute(userId: string, query: ListRecordsQuery): Promise<Page<EvidenceRecord>> {
    return this.records.findPageByUser(userId, query);
  }
}
