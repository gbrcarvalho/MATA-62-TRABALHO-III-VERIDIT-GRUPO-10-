import { Capture, type CaptureSnapshot } from '../../domain/capture.entity.js';
import { CaptureRepository } from '../../domain/ports/capture.repository.js';

export class InMemoryCaptureRepository extends CaptureRepository {
  private readonly snapshots = new Map<string, CaptureSnapshot>();

  async findById(id: string): Promise<Capture | null> {
    const snapshot = this.snapshots.get(id);
    return snapshot ? Capture.fromSnapshot(snapshot) : null;
  }

  async findAll(): Promise<Capture[]> {
    return [...this.snapshots.values()].map((snapshot) => Capture.fromSnapshot(snapshot));
  }

  async save(capture: Capture): Promise<void> {
    this.snapshots.set(capture.id, capture.toSnapshot());
  }
}
