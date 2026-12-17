import type { IntegrityManifest, SealedArtifact } from '@veridit/integrity';
import type { Capture, VideoMarkers } from '../../domain/capture.entity.js';
import type { CaptureEvent } from '../../domain/capture-event.js';
import type { CaptureStatus, CaptureType, CreditState } from '../../domain/enums.js';

export type CaptureResponseDto = {
  id: string;
  status: CaptureStatus;
  creditState: CreditState;
  type: CaptureType;
  title: string;
  url: string;
  startedAt: string;
  finishedAt: string | null;
  recordId: string;
  artifacts: SealedArtifact[];
  manifest: IntegrityManifest | null;
  videoMarkers: VideoMarkers | null;
  events: CaptureEvent[];
};

export function toCaptureResponse(capture: Capture): CaptureResponseDto {
  return {
    id: capture.id,
    status: capture.status,
    creditState: capture.creditState,
    type: capture.type,
    title: capture.title,
    url: capture.url,
    startedAt: capture.startedAt.toISOString(),
    finishedAt: capture.finishedAt?.toISOString() ?? null,
    recordId: capture.id,
    artifacts: capture.artifacts,
    manifest: capture.manifest ?? null,
    videoMarkers: capture.videoMarkers ?? null,
    events: capture.events,
  };
}
