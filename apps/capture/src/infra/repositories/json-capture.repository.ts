import { Capture, type CaptureSnapshot } from '../../domain/capture.entity.js';
import { CaptureRepository } from '../../domain/ports/capture.repository.js';
import { readTextIfExists, writeJsonAtomic } from '../files/file-store.js';
import { Mutex } from '../files/mutex.js';

export class JsonCaptureRepository extends CaptureRepository {
  private readonly mutex = new Mutex();

  constructor(private readonly filePath: string) {
    super();
  }

  async findById(id: string): Promise<Capture | null> {
    const snapshot = (await this.load()).find((item) => item.id === id);
    return snapshot ? Capture.fromSnapshot(snapshot) : null;
  }

  async findAll(): Promise<Capture[]> {
    return (await this.load()).map((snapshot) => Capture.fromSnapshot(snapshot));
  }

  save(capture: Capture): Promise<void> {
    return this.mutex.run(async () => {
      const snapshots = await this.load();
      const next = capture.toSnapshot();
      const index = snapshots.findIndex((item) => item.id === next.id);

      if (index >= 0) {
        snapshots[index] = next;
      } else {
        snapshots.push(next);
      }

      await writeJsonAtomic(this.filePath, snapshots);
    });
  }

  private async load(): Promise<CaptureSnapshot[]> {
    const text = await readTextIfExists(this.filePath);

    if (text === null) return [];

    let parsed: unknown;

    try {
      parsed = JSON.parse(text);
    } catch {
      throw this.corrupted();
    }

    if (!Array.isArray(parsed)) throw this.corrupted();

    return parsed as CaptureSnapshot[];
  }

  private corrupted(): Error {
    return new Error(
      `Arquivo de capturas inválido (${this.filePath}). Corrija ou remova o arquivo antes de reiniciar.`,
    );
  }
}
