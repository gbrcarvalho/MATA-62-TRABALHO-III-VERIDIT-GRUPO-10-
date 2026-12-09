import type { EvidenceRecord } from '../evidence-record.js';
import type { ListRecordsQuery } from '../list-records.query.js';
import type { Page } from '../page.js';

export abstract class RecordsRepository {
  abstract findPageByUser(userId: string, query: ListRecordsQuery): Promise<Page<EvidenceRecord>>;

  abstract findByIdAndUser(recordId: string, userId: string): Promise<EvidenceRecord | undefined>;
}
