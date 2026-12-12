import type { DataType } from '../../domain/data-type.js';
import type { EvidenceRecord } from '../../domain/evidence-record.js';
import type { RecordStatus } from '../../domain/record-status.js';

export class RecordDetailDto {
  private constructor(
    readonly recordId: string,
    readonly title: string,
    readonly startedAt: string,
    readonly finishedAt: string,
    readonly status: RecordStatus,
    readonly dataType: DataType[],
    readonly nOfImages: number,
    readonly nOfVideos: number,
    readonly userId: string,
  ) {}

  static fromRecord(record: EvidenceRecord): RecordDetailDto {
    return new RecordDetailDto(
      record.recordId,
      record.title,
      record.startedAt,
      record.finishedAt ?? '',
      record.status,
      record.dataType,
      record.nOfImages,
      record.nOfVideos,
      record.userId,
    );
  }
}
