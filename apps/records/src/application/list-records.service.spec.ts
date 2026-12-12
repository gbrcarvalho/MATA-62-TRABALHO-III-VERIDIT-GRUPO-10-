import { describe, expect, it, vi } from 'vitest';
import type { EvidenceRecord } from '../domain/evidence-record.js';
import { ListRecordsQuery } from '../domain/list-records.query.js';
import type { Page } from '../domain/page.js';
import { RecordsRepository } from '../domain/ports/records.repository.js';
import { RecordStatus } from '../domain/record-status.js';
import { ListRecordsService } from './list-records.service.js';

const record: EvidenceRecord = {
  recordId: 'record-1',
  userId: 'user-1',
  title: 'Registro 1',
  startedAt: '2026-11-11T10:00:00.000Z',
  finishedAt: null,
  status: RecordStatus.IN_PROGRESS,
  dataType: [],
  nOfImages: 0,
  nOfVideos: 0,
};

describe('ListRecordsService', () => {
  it('delega a busca para o repositório e devolve a página', async () => {
    const page: Page<EvidenceRecord> = {
      items: [record],
      page: 2,
      pageSize: 5,
      total: 11,
    };
    const findPageByUser = vi.fn().mockResolvedValue(page);
    const repository = {
      findPageByUser,
      findByIdAndUser: vi.fn(),
    } as unknown as RecordsRepository;
    const query = new ListRecordsQuery(2, 5, RecordStatus.COMPLETED);

    const service = new ListRecordsService(repository);
    const result = await service.execute('user-1', query);

    expect(result).toBe(page);
    expect(findPageByUser).toHaveBeenCalledWith('user-1', query);
  });
});
