import { RecordStore, type EvidenceRecord } from '../../domain/ports/record-store.js';
import { readTextIfExists, writeJsonAtomic } from '../files/file-store.js';
import { Mutex } from '../files/mutex.js';

export class JsonRecordStore extends RecordStore {
  private readonly mutex = new Mutex();

  constructor(
    private readonly filePath: string,
    private readonly seedPath: string,
  ) {
    super();
  }

  async findById(recordId: string): Promise<EvidenceRecord | null> {
    const records = await this.loadOrSeed();
    return records.find((record) => record.recordId === recordId) ?? null;
  }

  save(record: EvidenceRecord): Promise<void> {
    return this.mutex.run(async () => {
      const records = await this.loadOrSeed();
      const index = records.findIndex((item) => item.recordId === record.recordId);

      if (index >= 0) {
        records[index] = record;
      } else {
        records.push(record);
      }

      await writeJsonAtomic(this.filePath, records);
    });
  }

  private async loadOrSeed(): Promise<EvidenceRecord[]> {
    const current = await readTextIfExists(this.filePath);

    if (current !== null) return this.parse(current, this.filePath);

    const seed = await readTextIfExists(this.seedPath);

    return seed === null ? [] : this.parse(seed, this.seedPath);
  }

  private parse(text: string, path: string): EvidenceRecord[] {
    let parsed: unknown;

    try {
      parsed = JSON.parse(text);
    } catch {
      throw new Error(`Arquivo de registros inválido (${path}).`);
    }

    if (!Array.isArray(parsed)) {
      throw new Error(`Arquivo de registros inválido (${path}): esperado um array.`);
    }

    return parsed as EvidenceRecord[];
  }
}
