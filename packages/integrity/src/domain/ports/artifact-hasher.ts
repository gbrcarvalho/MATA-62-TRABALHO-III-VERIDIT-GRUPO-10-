export abstract class ArtifactHasher {
  abstract hash(bytes: Buffer): string;
}
