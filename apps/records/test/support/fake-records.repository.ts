import { DataType } from '../../src/domain/data-type.js';
import type { EvidenceRecord } from '../../src/domain/evidence-record.js';
import type { ListRecordsQuery } from '../../src/domain/list-records.query.js';
import type { Page } from '../../src/domain/page.js';
import { RecordsRepository } from '../../src/domain/ports/records.repository.js';
import { RecordStatus } from '../../src/domain/record-status.js';

/** Mesmo id do usuário de demonstração em `database/seed.json`. */
export const DEMO_USER_ID = '25e74d09-a55e-4ac1-b12d-3e55ef92b034';

/** Usuário que não possui registros no seed. */
export const OTHER_USER_ID = '9f8e7d6c-5b4a-4321-9876-0fedcba98765';

const makeRecord = (
  overrides: Partial<EvidenceRecord> &
    Pick<EvidenceRecord, 'recordId' | 'userId' | 'title' | 'startedAt' | 'status'>,
): EvidenceRecord => ({
  finishedAt: null,
  dataType: [DataType.IMAGE],
  nOfImages: 1,
  nOfVideos: 0,
  ...overrides,
});

/**
 * Repositório fake usado no e2e para cenários que o seed não cobre:
 * total maior que a página, usuários distintos e registros com todos os campos.
 */
export class FakeRecordsRepository extends RecordsRepository {
  readonly records: EvidenceRecord[] = [
    makeRecord({
      recordId: 'fake-0000',
      userId: DEMO_USER_ID,
      title: 'Fake mais antigo',
      startedAt: '2026-11-01T10:00:00.000Z',
      finishedAt: '2026-11-01T10:05:00.000Z',
      status: RecordStatus.COMPLETED,
      dataType: [DataType.IMAGE],
      nOfImages: 1,
      nOfVideos: 0,
    }),
    makeRecord({
      recordId: 'fake-0001',
      userId: DEMO_USER_ID,
      title: 'Fake mais recente',
      startedAt: '2026-11-02T10:00:00.000Z',
      finishedAt: '2026-11-02T10:05:00.000Z',
      status: RecordStatus.COMPLETED,
      dataType: [DataType.IMAGE, DataType.VIDEO],
      nOfImages: 1,
      nOfVideos: 1,
    }),
  ];

  /** Quando definido, simula um total maior que a quantidade de itens da página. */
  totalOverride?: number;

  lastQuery?: { userId: string; query: ListRecordsQuery };

  reset(): void {
    this.totalOverride = undefined;
    this.lastQuery = undefined;
  }

  async findPageByUser(
    userId: string,
    query: ListRecordsQuery,
  ): Promise<Page<EvidenceRecord>> {
    this.lastQuery = { userId, query };

    const filtered = this.records.filter((record) => record.userId === userId);
    const start = (query.page - 1) * query.pageSize;
    const items = filtered.slice(start, start + query.pageSize);

    return {
      items,
      page: query.page,
      pageSize: query.pageSize,
      total: this.totalOverride ?? filtered.length,
    };
  }

  async findByIdAndUser(recordId: string, userId: string): Promise<EvidenceRecord | undefined> {
    return this.records.find(
      (record) => record.recordId === recordId && record.userId === userId,
    );
  }
}
