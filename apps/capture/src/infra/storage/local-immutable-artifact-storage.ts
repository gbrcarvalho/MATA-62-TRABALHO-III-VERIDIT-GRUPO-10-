import { chmod, mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { ArtifactAlreadyExists, ArtifactStorageError } from '../../domain/errors.js';
import type { CapturedArtifact } from '../../domain/ports/capture-engine.js';
import { ArtifactStorage } from '../../domain/ports/artifact-storage.js';

const CAPTURE_ID_PATTERN = /^[A-Za-z0-9-]+$/;
const ARTIFACT_NAME_PATTERN = /^[A-Za-z0-9._-]+$/;

export class LocalImmutableArtifactStorage extends ArtifactStorage {
  constructor(private readonly rootDirectory: string) {
    super();
  }

  async put(captureId: string, artifact: CapturedArtifact): Promise<void> {
    const target = this.pathFor(captureId, artifact.name);

    await mkdir(dirname(target), { recursive: true });

    try {
      await writeFile(target, artifact.bytes, { flag: 'wx' });
    } catch (error) {
      if (errorCode(error) !== 'EEXIST') {
        throw new ArtifactStorageError(`Falha ao gravar o artefato ${artifact.name}`);
      }

      const existing = await readFile(target);

      if (existing.equals(artifact.bytes)) return;

      throw new ArtifactAlreadyExists(artifact.name);
    }

    await chmod(target, 0o444).catch(() => undefined);
  }

  async read(captureId: string, name: string): Promise<Buffer> {
    try {
      return await readFile(this.pathFor(captureId, name));
    } catch {
      throw new ArtifactStorageError(`Artefato não encontrado: ${name}`);
    }
  }

  private pathFor(captureId: string, name: string): string {
    if (!CAPTURE_ID_PATTERN.test(captureId)) {
      throw new ArtifactStorageError('Identificador de captura inválido para armazenamento');
    }

    if (!ARTIFACT_NAME_PATTERN.test(name) || name.includes('..')) {
      throw new ArtifactStorageError(`Nome de artefato inválido: ${name}`);
    }

    return join(this.rootDirectory, 'captures', captureId, name);
  }
}

function errorCode(error: unknown): string | undefined {
  return (error as NodeJS.ErrnoException | null)?.code;
}
