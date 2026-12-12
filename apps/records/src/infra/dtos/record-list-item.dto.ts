import type { EvidenceRecord } from '../../domain/evidence-record.js';
import type { RecordStatus } from '../../domain/record-status.js';

export class RecordListItemDto {
  private constructor(
    readonly recordId: string,
    readonly title: string,
    readonly startedAt: string,
    readonly finishedAt: string,
    readonly status: RecordStatus,
  ) {}

  static fromRecord(record: EvidenceRecord): RecordListItemDto {
    return new RecordListItemDto(
      record.recordId,
      record.title,
      record.startedAt,
      record.finishedAt ?? '',
      record.status,
    );
  }
}
