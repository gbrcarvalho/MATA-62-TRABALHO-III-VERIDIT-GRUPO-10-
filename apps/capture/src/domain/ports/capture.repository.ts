import type { Capture } from '../capture.entity.js';

export abstract class CaptureRepository {
  abstract findById(id: string): Promise<Capture | null>;
  abstract findAll(): Promise<Capture[]>;
  abstract save(capture: Capture): Promise<void>;
}
