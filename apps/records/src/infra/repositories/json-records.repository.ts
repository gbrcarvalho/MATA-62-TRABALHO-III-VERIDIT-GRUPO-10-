import { readFile } from 'node:fs/promises';
import type { EvidenceRecord } from '../../domain/evidence-record.js';
import type { ListRecordsQuery } from '../../domain/list-records.query.js';
import type { Page } from '../../domain/page.js';
import { RecordsStoreUnavailable } from '../../domain/errors.js';
import { RecordsRepository } from '../../domain/ports/records.repository.js';

const MAX_ATTEMPTS = 5;
const RETRYABLE_CODES = new Set(['EPERM', 'EBUSY']);

function paginate<T>(items: T[], page: number, pageSize: number): Page<T> {
  const total = items.length;
  const start = (page - 1) * pageSize;
  const end = start + pageSize;

  return {
    items: items.slice(start, end),
    page,
    pageSize,
    total,
  };
}

export class JsonRecordsRepository extends RecordsRepository {
  constructor(
    private readonly recordsPath: string,
    private readonly seedPath: string,
  ) {
    super();
  }

  async findPageByUser(userId: string, query: ListRecordsQuery): Promise<Page<EvidenceRecord>> {
    const { page, pageSize, status } = query;
    const records = await this.load();

    const filteredRecords = records.filter(
      (record) => record.userId === userId && (status === undefined || record.status === status),
    );

    const sortedRecords = [...filteredRecords].sort(
      (a, b) => new Date(b.startedAt).getTime() - new Date(a.startedAt).getTime(),
    );

    return paginate(sortedRecords, page, pageSize);
  }

  async findByIdAndUser(recordId: string, userId: string): Promise<EvidenceRecord | undefined> {
    const records = await this.load();

    return records.find((record) => record.userId === userId && record.recordId === recordId);
  }

  private async load(): Promise<EvidenceRecord[]> {
    const text =
      (await this.readOrNull(this.recordsPath)) ?? (await this.readOrNull(this.seedPath));

    if (text === null) return [];

    let parsed: unknown;

    try {
      parsed = JSON.parse(text);
    } catch {
      throw new RecordsStoreUnavailable(`Arquivo de registros inválido: ${this.recordsPath}`);
    }

    if (!Array.isArray(parsed)) {
      throw new RecordsStoreUnavailable(`Arquivo de registros inválido: ${this.recordsPath}`);
    }

    return parsed as EvidenceRecord[];
  }

  private async readOrNull(path: string): Promise<string | null> {
    for (let attempt = 1; ; attempt += 1) {
      try {
        return await readFile(path, 'utf-8');
      } catch (error) {
        const code = (error as NodeJS.ErrnoException).code;

        if (code === 'ENOENT') return null;

        if (!RETRYABLE_CODES.has(code ?? '')) {
          throw new RecordsStoreUnavailable(`Falha ao ler ${path}`);
        }

        if (attempt >= MAX_ATTEMPTS) {
          throw new RecordsStoreUnavailable(`Arquivo de registros em uso: ${path}`);
        }

        await new Promise((resolve) => setTimeout(resolve, 20 * attempt));
      }
    }
  }
}
