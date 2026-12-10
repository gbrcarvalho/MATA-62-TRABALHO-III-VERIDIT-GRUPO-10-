import { ArtifactAlreadyExists, ArtifactStorageError } from '../../domain/errors.js';
import type { CapturedArtifact } from '../../domain/ports/capture-engine.js';
import { ArtifactStorage } from '../../domain/ports/artifact-storage.js';

export class InMemoryArtifactStorage extends ArtifactStorage {
  private readonly items = new Map<string, Buffer>();

  async put(captureId: string, artifact: CapturedArtifact): Promise<void> {
    const key = `${captureId}/${artifact.name}`;
    const existing = this.items.get(key);

    if (existing) {
      if (existing.equals(artifact.bytes)) return;
      throw new ArtifactAlreadyExists(artifact.name);
    }

    this.items.set(key, Buffer.from(artifact.bytes));
  }

  async read(captureId: string, name: string): Promise<Buffer> {
    const bytes = this.items.get(`${captureId}/${name}`);

    if (!bytes) throw new ArtifactStorageError(`Artefato não encontrado: ${name}`);

    return Buffer.from(bytes);
  }
}
