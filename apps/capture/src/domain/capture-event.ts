import type { CaptureStatus } from './enums.js';

export type CaptureEventType =
  | 'STATUS_CHANGED'
  | 'CREDIT_RESERVED'
  | 'CREDIT_COMMITTED'
  | 'CREDIT_COMMIT_FAILED'
  | 'CREDIT_RELEASED'
  | 'CREDIT_RELEASE_FAILED'
  | 'CREDIT_UNSETTLED'
  | 'ARTIFACT_ADDED'
  | 'ARTIFACT_SEALED'
  | 'RECORDING_STARTED'
  | 'RECORDING_STOPPED'
  | 'RECORD_WRITTEN'
  | 'RECORD_SYNC_FAILED'
  | 'EMAIL_QUEUED'
  | 'ERROR';

export type CaptureEvent = {
  at: string;
  type: CaptureEventType;
  from?: CaptureStatus;
  to?: CaptureStatus;
  message?: string;
};
