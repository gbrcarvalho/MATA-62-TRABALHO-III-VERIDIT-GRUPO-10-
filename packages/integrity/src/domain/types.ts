import type { ArtifactHasher } from './ports/artifact-hasher.js';
import type { ManifestSigner } from './ports/manifest-signer.js';

export type ArtifactInput = {
  name: string;
  mimeType: string;
  bytes: Buffer;
};

export type SealedArtifact = {
  name: string;
  mimeType: string;
  size: number;
  sha256: string;
  sealedAt: string;
};

export type VideoMarkers = {
  startMs: number;
  endMs?: number;
};

export type IntegrityManifest = {
  captureId: string;
  userId: string;
  sealedAt: string;
  algorithm: 'HMAC-SHA256';
  artifacts: SealedArtifact[];
  video?: VideoMarkers;
  signature: string;
};

export type SealArtifactsInput = {
  captureId: string;
  userId: string;
  artifacts: ArtifactInput[];
  timestamp: Date;
  hasher: ArtifactHasher;
  signer: ManifestSigner;
  video?: VideoMarkers;
};
