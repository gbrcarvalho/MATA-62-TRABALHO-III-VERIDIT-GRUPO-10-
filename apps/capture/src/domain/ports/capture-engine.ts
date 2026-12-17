import type { RemoteBrowserSession } from './remote-browser-session.js';

export type CapturedArtifact = {
  name: string;
  mimeType: string;
  bytes: Buffer;
};

export abstract class CaptureEngine {
  abstract openSession(captureId: string, url: string): Promise<RemoteBrowserSession>;
  abstract getSession(captureId: string): RemoteBrowserSession | undefined;
  abstract abortAll(): Promise<void>;
}
