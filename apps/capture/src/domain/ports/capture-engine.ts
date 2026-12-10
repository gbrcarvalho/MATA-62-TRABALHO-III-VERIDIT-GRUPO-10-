export type CapturedArtifact = {
  name: string;
  mimeType: string;
  bytes: Buffer;
};

export abstract class CaptureEngine {
  abstract captureScreenshot(captureId: string, url: string): Promise<CapturedArtifact>;
  abstract startVideo(captureId: string, url: string): Promise<void>;
  abstract stopVideo(captureId: string): Promise<CapturedArtifact>;
  abstract abortVideo(captureId: string): Promise<void>;
}
