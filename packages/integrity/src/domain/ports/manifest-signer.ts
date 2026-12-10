export abstract class ManifestSigner {
  abstract sign(payload: string): string;
  abstract verify(payload: string, signature: string): boolean;
}
