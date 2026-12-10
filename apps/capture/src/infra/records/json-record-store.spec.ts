import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { EvidenceRecord } from '../../domain/ports/record-store.js';
import { JsonRecordStore } from './json-record-store.js';

const SEED: EvidenceRecord[] = [
  {
    recordId: 'record-0000',
    userId: 'user-seed',
    title: 'Registro seed',
    startedAt: '2026-11-10T20:21:00.000Z',
    finishedAt: '',
    status: 0,
    dataType: ['IMAGE'],
    nOfImages: 1,
    nOfVideos: 0,
  },
];

function record(id: string, status: EvidenceRecord['status'] = 0): EvidenceRecord {
  return {
    recordId: id,
    userId: 'user-1',
    title: `Registro ${id}`,
    startedAt: '2026-12-08T12:00:00.000Z',
    finishedAt: status === 0 ? '' : '2026-12-08T12:00:02.000Z',
    status,
    dataType: ['VIDEO'],
    nOfImages: 0,
    nOfVideos: 1,
  };
}

describe('JsonRecordStore', () => {
  let directory: string;
  let file: string;
  let seed: string;

  beforeEach(async () => {
    directory = await mkdtemp(join(tmpdir(), 'capture-records-'));
    await mkdir(join(directory, 'records'), { recursive: true });
    file = join(directory, 'records', 'records.json');
    seed = join(directory, 'records', 'seed.json');
    await writeFile(seed, JSON.stringify(SEED, null, 2), 'utf-8');
  });

  afterEach(async () => {
    await rm(directory, { recursive: true, force: true });
  });

  it('copia o seed na primeira escrita e mantém o seed intacto', async () => {
    const seedBefore = await readFile(seed, 'utf-8');
    const store = new JsonRecordStore(file, seed);

    await store.save(record('capture-1'));

    const written = JSON.parse(await readFile(file, 'utf-8')) as EvidenceRecord[];
    expect(written.map((item) => item.recordId)).toEqual(['record-0000', 'capture-1']);
    expect(await readFile(seed, 'utf-8')).toBe(seedBefore);
  });

  it('atualiza o registro existente em vez de duplicar', async () => {
    const store = new JsonRecordStore(file, seed);
    await store.save(record('capture-1', 0));

    await store.save(record('capture-1', 1));

    const written = JSON.parse(await readFile(file, 'utf-8')) as EvidenceRecord[];
    const matches = written.filter((item) => item.recordId === 'capture-1');
    expect(matches).toHaveLength(1);
    expect(matches[0].status).toBe(1);
  });

  it('lê o registro gravado por outra instância', async () => {
    await new JsonRecordStore(file, seed).save(record('capture-1', 2));

    const found = await new JsonRecordStore(file, seed).findById('capture-1');

    expect(found).toMatchObject({ recordId: 'capture-1', status: 2 });
  });

  it('encontra registros do seed antes da primeira escrita', async () => {
    const found = await new JsonRecordStore(file, seed).findById('record-0000');

    expect(found?.title).toBe('Registro seed');
  });

  it('cria o arquivo só com o novo registro quando o seed não existe', async () => {
    const store = new JsonRecordStore(file, join(directory, 'inexistente.json'));

    await store.save(record('capture-1'));

    const written = JSON.parse(await readFile(file, 'utf-8')) as EvidenceRecord[];
    expect(written.map((item) => item.recordId)).toEqual(['capture-1']);
  });

  it('não perde escritas concorrentes', async () => {
    const store = new JsonRecordStore(file, seed);
    const ids = Array.from({ length: 20 }, (_, index) => `capture-${index}`);

    await Promise.all(ids.map((id) => store.save(record(id))));

    const written = JSON.parse(await readFile(file, 'utf-8')) as EvidenceRecord[];
    expect(written.map((item) => item.recordId)).toEqual(expect.arrayContaining(ids));
    expect(written).toHaveLength(ids.length + 1);
  });

  it('falha com mensagem clara quando o arquivo está corrompido', async () => {
    await writeFile(file, '[não é json', 'utf-8');

    await expect(new JsonRecordStore(file, seed).findById('x')).rejects.toThrow(
      /Arquivo de registros inválido/,
    );
  });
});
