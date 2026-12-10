import type { CapturedArtifact } from './capture-engine.js';

export abstract class ArtifactStorage {
  abstract put(captureId: string, artifact: CapturedArtifact): Promise<void>;
  abstract read(captureId: string, name: string): Promise<Buffer>;
}
