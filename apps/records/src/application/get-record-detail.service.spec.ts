import { describe, expect, it, vi } from 'vitest';
import type { EvidenceRecord } from '../domain/evidence-record.js';
import { RecordNotFound } from '../domain/errors.js';
import { RecordsRepository } from '../domain/ports/records.repository.js';
import { RecordStatus } from '../domain/record-status.js';
import { GetRecordDetailService } from './get-record-detail.service.js';

const record: EvidenceRecord = {
  recordId: 'record-1',
  userId: 'user-1',
  title: 'Registro 1',
  startedAt: '2026-11-11T10:00:00.000Z',
  finishedAt: '2026-11-11T10:01:00.000Z',
  status: RecordStatus.COMPLETED,
  dataType: [],
  nOfImages: 0,
  nOfVideos: 0,
};

describe('GetRecordDetailService', () => {
  it('devolve o registro do usuário', async () => {
    const findByIdAndUser = vi.fn().mockResolvedValue(record);
    const repository = {
      findPageByUser: vi.fn(),
      findByIdAndUser,
    } as unknown as RecordsRepository;

    const service = new GetRecordDetailService(repository);
    const result = await service.execute('user-1', 'record-1');

    expect(result).toBe(record);
    expect(findByIdAndUser).toHaveBeenCalledWith('record-1', 'user-1');
  });

  it('lança RecordNotFound quando o registro não existe ou é de outro usuário', async () => {
    const repository = {
      findPageByUser: vi.fn(),
      findByIdAndUser: vi.fn().mockResolvedValue(undefined),
    } as unknown as RecordsRepository;

    const service = new GetRecordDetailService(repository);

    await expect(service.execute('user-1', 'record-x')).rejects.toBeInstanceOf(RecordNotFound);
  });
});
