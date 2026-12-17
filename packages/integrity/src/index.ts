export { IntegrityError } from './domain/errors.js';
export { ArtifactHasher } from './domain/ports/artifact-hasher.js';
export { ManifestSigner } from './domain/ports/manifest-signer.js';
export { TimestampProvider } from './domain/ports/timestamp-provider.js';
export type {
  ArtifactInput,
  IntegrityManifest,
  SealArtifactsInput,
  SealedArtifact,
  VideoMarkers,
} from './domain/types.js';
export { sealArtifacts, verifyManifest } from './application/manifest.js';
export { Sha256ArtifactHasher, sha256 } from './infra/sha256-artifact-hasher.js';
export { HmacManifestSigner } from './infra/hmac-manifest-signer.js';
export { SystemTimestampProvider } from './infra/system-timestamp-provider.js';
