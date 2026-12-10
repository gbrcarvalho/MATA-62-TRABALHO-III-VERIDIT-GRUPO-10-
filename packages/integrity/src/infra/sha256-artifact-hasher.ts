import { createHash } from 'node:crypto';
import { ArtifactHasher } from '../domain/ports/artifact-hasher.js';

export function sha256(bytes: Buffer): string {
  return createHash('sha256').update(bytes).digest('hex');
}

export class Sha256ArtifactHasher extends ArtifactHasher {
  hash(bytes: Buffer): string {
    return sha256(bytes);
  }
}
