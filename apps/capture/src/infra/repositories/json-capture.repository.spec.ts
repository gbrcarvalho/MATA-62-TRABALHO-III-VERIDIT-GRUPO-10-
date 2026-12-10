import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { Capture } from '../../domain/capture.entity.js';
import { CaptureType, CaptureStatus } from '../../domain/enums.js';
import { JsonCaptureRepository } from './json-capture.repository.js';

function newCapture(id: string): Capture {
  return Capture.create({
    id,
    userId: 'user-1',
    userEmail: 'user@example.com',
    userName: 'Usuário',
    title: 'Publicação',
    url: 'https://exemplo.com',
    type: CaptureType.SCREENSHOT,
  });
}

describe('JsonCaptureRepository', () => {
  let directory: string;
  let file: string;

  beforeEach(async () => {
    directory = await mkdtemp(join(tmpdir(), 'capture-repo-'));
    file = join(directory, 'database', 'captures.json');
  });

  afterEach(async () => {
    await rm(directory, { recursive: true, force: true });
  });

  it('retorna vazio quando o arquivo ainda não existe', async () => {
    const repository = new JsonCaptureRepository(file);

    expect(await repository.findAll()).toEqual([]);
    expect(await repository.findById('x')).toBeNull();
  });

  it('persiste capturas entre instâncias', async () => {
    const first = new JsonCaptureRepository(file);
    await first.save(newCapture('capture-1'));
    await first.save(newCapture('capture-2'));

    const second = new JsonCaptureRepository(file);
    const found = await second.findById('capture-2');

    expect(found?.status).toBe(CaptureStatus.RESERVED);
    expect((await second.findAll()).map((capture) => capture.id)).toEqual([
      'capture-1',
      'capture-2',
    ]);
  });

  it('atualiza a captura existente sem duplicar', async () => {
    const repository = new JsonCaptureRepository(file);
    const capture = newCapture('capture-1');
    await repository.save(capture);

    capture.markInterrupted('falha');
    await repository.save(capture);

    const all = await repository.findAll();
    expect(all).toHaveLength(1);
    expect(all[0].status).toBe(CaptureStatus.INTERRUPTED);
  });

  it('grava JSON legível com a lista de capturas', async () => {
    const repository = new JsonCaptureRepository(file);
    await repository.save(newCapture('capture-1'));

    const parsed = JSON.parse(await readFile(file, 'utf-8'));

    expect(Array.isArray(parsed)).toBe(true);
    expect(parsed[0].id).toBe('capture-1');
  });

  it('falha com mensagem clara quando o arquivo está corrompido e não o sobrescreve', async () => {
    await mkdir(join(directory, 'database'), { recursive: true });
    await writeFile(file, '{ não é json', 'utf-8');

    const repository = new JsonCaptureRepository(file);

    await expect(repository.findAll()).rejects.toThrow(/Arquivo de capturas inválido/);
    expect(await readFile(file, 'utf-8')).toBe('{ não é json');
  });
});
