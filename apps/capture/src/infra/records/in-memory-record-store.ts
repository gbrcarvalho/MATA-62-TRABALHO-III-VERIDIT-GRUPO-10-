import { RecordsUnavailable } from '../../domain/errors.js';
import { RecordStore, type EvidenceRecord } from '../../domain/ports/record-store.js';

export class InMemoryRecordStore extends RecordStore {
  private readonly records = new Map<string, EvidenceRecord>();
  private unavailable = false;

  setUnavailable(value: boolean): void {
    this.unavailable = value;
  }

  async save(record: EvidenceRecord): Promise<void> {
    if (this.unavailable) throw new RecordsUnavailable();

    this.records.set(record.recordId, { ...record, dataType: [...record.dataType] });
  }

  async findById(recordId: string): Promise<EvidenceRecord | null> {
    const record = this.records.get(recordId);
    return record ? { ...record, dataType: [...record.dataType] } : null;
  }
}
