import { IntegrityError } from '../domain/errors.js';
import type { ArtifactHasher } from '../domain/ports/artifact-hasher.js';
import type { ManifestSigner } from '../domain/ports/manifest-signer.js';
import type {
  ArtifactInput,
  IntegrityManifest,
  SealArtifactsInput,
  SealedArtifact,
} from '../domain/types.js';

const ARTIFACT_NAME_PATTERN = /^[A-Za-z0-9._-]+$/;

export function sealArtifacts(input: SealArtifactsInput): IntegrityManifest {
  if (input.artifacts.length === 0) {
    throw new IntegrityError('A captura precisa ter pelo menos um artefato');
  }

  const sealedAt = input.timestamp.toISOString();
  const seen = new Set<string>();

  const artifacts: SealedArtifact[] = input.artifacts
    .map((artifact) => sealArtifact(artifact, sealedAt, seen, input.hasher))
    .sort((a, b) => compareNames(a.name, b.name));

  const payload = canonicalPayload({
    captureId: input.captureId,
    userId: input.userId,
    sealedAt,
    artifacts,
  });

  return {
    captureId: input.captureId,
    userId: input.userId,
    sealedAt,
    algorithm: 'HMAC-SHA256',
    artifacts,
    signature: input.signer.sign(payload),
  };
}

export function verifyManifest(manifest: IntegrityManifest, signer: ManifestSigner): boolean {
  if (manifest.algorithm !== 'HMAC-SHA256') return false;

  const payload = canonicalPayload({
    captureId: manifest.captureId,
    userId: manifest.userId,
    sealedAt: manifest.sealedAt,
    artifacts: manifest.artifacts,
  });

  return signer.verify(payload, manifest.signature);
}

function sealArtifact(
  artifact: ArtifactInput,
  sealedAt: string,
  seen: Set<string>,
  hasher: ArtifactHasher,
): SealedArtifact {
  if (!ARTIFACT_NAME_PATTERN.test(artifact.name)) {
    throw new IntegrityError(`Nome de artefato inválido: ${artifact.name}`);
  }

  if (seen.has(artifact.name)) {
    throw new IntegrityError(`Artefato duplicado: ${artifact.name}`);
  }

  seen.add(artifact.name);

  if (artifact.bytes.length === 0) {
    throw new IntegrityError(`Artefato vazio: ${artifact.name}`);
  }

  return {
    name: artifact.name,
    mimeType: artifact.mimeType,
    size: artifact.bytes.length,
    sha256: hasher.hash(artifact.bytes),
    sealedAt,
  };
}

function compareNames(a: string, b: string): number {
  if (a === b) return 0;
  return a < b ? -1 : 1;
}

function canonicalPayload(
  input: Pick<IntegrityManifest, 'captureId' | 'userId' | 'sealedAt'> & {
    artifacts: SealedArtifact[];
  },
): string {
  return JSON.stringify({
    captureId: input.captureId,
    userId: input.userId,
    sealedAt: input.sealedAt,
    artifacts: input.artifacts.map((artifact) => ({
      name: artifact.name,
      mimeType: artifact.mimeType,
      size: artifact.size,
      sha256: artifact.sha256,
      sealedAt: artifact.sealedAt,
    })),
  });
}
