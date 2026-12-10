import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { RecordsStoreUnavailable } from '../../domain/errors.js';
import type { EvidenceRecord } from '../../domain/evidence-record.js';
import { ListRecordsQuery } from '../../domain/list-records.query.js';
import { RecordStatus } from '../../domain/record-status.js';
import { JsonRecordsRepository } from './json-records.repository.js';

const USER = 'user-1';

function record(recordId: string, overrides: Partial<EvidenceRecord> = {}): EvidenceRecord {
  return {
    recordId,
    userId: USER,
    title: `Registro ${recordId}`,
    startedAt: '2026-12-08T12:00:00.000Z',
    finishedAt: '',
    status: RecordStatus.IN_PROGRESS,
    dataType: ['IMAGE'] as unknown as EvidenceRecord['dataType'],
    nOfImages: 1,
    nOfVideos: 0,
    ...overrides,
  };
}

function query(
  page: number,
  pageSize: number,
  status?: keyof typeof RecordStatus,
): ListRecordsQuery {
  return new ListRecordsQuery(page, pageSize, status ? RecordStatus[status] : undefined);
}

describe('JsonRecordsRepository', () => {
  let directory: string;
  let recordsPath: string;
  let seedPath: string;

  beforeEach(async () => {
    directory = await mkdtemp(join(tmpdir(), 'records-repo-'));
    recordsPath = join(directory, 'records.json');
    seedPath = join(directory, 'seed.json');
  });

  afterEach(async () => {
    await rm(directory, { recursive: true, force: true });
  });

  it('usa o seed quando records.json ainda não existe', async () => {
    await writeFile(seedPath, JSON.stringify([record('seed-1')]), 'utf-8');

    const repository = new JsonRecordsRepository(recordsPath, seedPath);

    expect((await repository.findByIdAndUser('seed-1', USER))?.recordId).toBe('seed-1');
  });

  it('prefere records.json ao seed quando ambos existem', async () => {
    await writeFile(seedPath, JSON.stringify([record('seed-1')]), 'utf-8');
    await writeFile(recordsPath, JSON.stringify([record('capture-1')]), 'utf-8');

    const repository = new JsonRecordsRepository(recordsPath, seedPath);

    expect(await repository.findByIdAndUser('seed-1', USER)).toBeUndefined();
    expect((await repository.findByIdAndUser('capture-1', USER))?.recordId).toBe('capture-1');
  });

  it('relê o arquivo a cada consulta, sem reiniciar o processo', async () => {
    await writeFile(recordsPath, JSON.stringify([]), 'utf-8');
    const repository = new JsonRecordsRepository(recordsPath, seedPath);

    expect((await repository.findPageByUser(USER, query(1, 10))).total).toBe(0);

    await writeFile(recordsPath, JSON.stringify([record('capture-1')]), 'utf-8');

    expect((await repository.findPageByUser(USER, query(1, 10))).total).toBe(1);
  });

  it('filtra por usuário e status antes de paginar, com total correto', async () => {
    await writeFile(
      recordsPath,
      JSON.stringify([
        record('a', { startedAt: '2026-12-01T10:00:00.000Z', status: RecordStatus.COMPLETED }),
        record('b', { startedAt: '2026-12-02T10:00:00.000Z', status: RecordStatus.COMPLETED }),
        record('c', { startedAt: '2026-12-03T10:00:00.000Z', status: RecordStatus.FAILED }),
        record('d', { startedAt: '2026-12-04T10:00:00.000Z', userId: 'outro' }),
        record('e', { startedAt: '2026-12-05T10:00:00.000Z', status: RecordStatus.COMPLETED }),
      ]),
      'utf-8',
    );
    const repository = new JsonRecordsRepository(recordsPath, seedPath);

    const page = await repository.findPageByUser(USER, query(1, 2, 'COMPLETED'));

    expect(page.total).toBe(3);
    expect(page.items.map((item) => item.recordId)).toEqual(['e', 'b']);

    const second = await repository.findPageByUser(USER, query(2, 2, 'COMPLETED'));
    expect(second.items.map((item) => item.recordId)).toEqual(['a']);
  });

  it('não encontra registro de outro usuário', async () => {
    await writeFile(recordsPath, JSON.stringify([record('capture-1')]), 'utf-8');
    const repository = new JsonRecordsRepository(recordsPath, seedPath);

    expect(await repository.findByIdAndUser('capture-1', 'outro')).toBeUndefined();
  });

  it('retorna lista vazia quando nem records.json nem seed existem', async () => {
    const repository = new JsonRecordsRepository(recordsPath, seedPath);

    expect((await repository.findPageByUser(USER, query(1, 10))).total).toBe(0);
  });

  it('sinaliza indisponibilidade quando o arquivo está corrompido', async () => {
    await writeFile(recordsPath, '{ não é json', 'utf-8');
    const repository = new JsonRecordsRepository(recordsPath, seedPath);

    await expect(repository.findByIdAndUser('x', USER)).rejects.toThrow(RecordsStoreUnavailable);
  });
});
