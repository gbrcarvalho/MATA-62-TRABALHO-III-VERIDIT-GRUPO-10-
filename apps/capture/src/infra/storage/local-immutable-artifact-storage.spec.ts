import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { ArtifactAlreadyExists, ArtifactStorageError } from '../../domain/errors.js';
import { LocalImmutableArtifactStorage } from './local-immutable-artifact-storage.js';

const CAPTURE_ID = 'capture-1';

describe('LocalImmutableArtifactStorage', () => {
  let directory: string;
  let storage: LocalImmutableArtifactStorage;

  beforeEach(async () => {
    directory = await mkdtemp(join(tmpdir(), 'capture-storage-'));
    storage = new LocalImmutableArtifactStorage(directory);
  });

  afterEach(async () => {
    await rm(directory, { recursive: true, force: true });
  });

  it('grava e lê o artefato', async () => {
    await storage.put(CAPTURE_ID, {
      name: 'capture.png',
      mimeType: 'image/png',
      bytes: Buffer.from('a'),
    });

    expect((await storage.read(CAPTURE_ID, 'capture.png')).toString()).toBe('a');
  });

  it('aceita regravar o mesmo conteúdo sem erro', async () => {
    const artifact = { name: 'capture.png', mimeType: 'image/png', bytes: Buffer.from('a') };
    await storage.put(CAPTURE_ID, artifact);

    await expect(storage.put(CAPTURE_ID, artifact)).resolves.toBeUndefined();
  });

  it('não sobrescreve artefato com conteúdo diferente', async () => {
    await storage.put(CAPTURE_ID, {
      name: 'capture.png',
      mimeType: 'image/png',
      bytes: Buffer.from('a'),
    });

    await expect(
      storage.put(CAPTURE_ID, {
        name: 'capture.png',
        mimeType: 'image/png',
        bytes: Buffer.from('b'),
      }),
    ).rejects.toThrow(ArtifactAlreadyExists);
    expect((await storage.read(CAPTURE_ID, 'capture.png')).toString()).toBe('a');
  });

  it('rejeita identificador de captura com separador de caminho', async () => {
    await expect(
      storage.put('../fora', {
        name: 'capture.png',
        mimeType: 'image/png',
        bytes: Buffer.from('a'),
      }),
    ).rejects.toThrow(ArtifactStorageError);
  });

  it('rejeita nome de artefato com caminho', async () => {
    await expect(
      storage.put(CAPTURE_ID, { name: '../x.png', mimeType: 'image/png', bytes: Buffer.from('a') }),
    ).rejects.toThrow(ArtifactStorageError);
  });

  it('informa quando o artefato não existe', async () => {
    await expect(storage.read(CAPTURE_ID, 'nada.png')).rejects.toThrow(/não encontrado/);
  });
});
