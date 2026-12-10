import { CaptureEngineError } from '../../domain/errors.js';
import { CaptureEngine, type CapturedArtifact } from '../../domain/ports/capture-engine.js';

const PNG_1X1 = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==',
  'base64',
);

const SYNTHETIC_MP4 = Buffer.from(
  ['00000018', '66747970', '69736f6d', '00000200', '69736f6d', '61766331'].join(''),
  'hex',
);

export type FakeEngineFailure = 'screenshot' | 'video-start' | 'video-stop';

export class FakeCaptureEngine extends CaptureEngine {
  failOn: FakeEngineFailure | null = null;

  private readonly sessions = new Set<string>();

  async captureScreenshot(): Promise<CapturedArtifact> {
    this.assertNotFailing('screenshot');

    return { name: 'capture.png', mimeType: 'image/png', bytes: PNG_1X1 };
  }

  async startVideo(captureId: string): Promise<void> {
    this.assertNotFailing('video-start');

    this.sessions.add(captureId);
  }

  async stopVideo(captureId: string): Promise<CapturedArtifact> {
    this.assertNotFailing('video-stop');

    if (!this.sessions.delete(captureId)) {
      throw new CaptureEngineError('Sessão de gravação não encontrada');
    }

    return { name: 'capture.mp4', mimeType: 'video/mp4', bytes: SYNTHETIC_MP4 };
  }

  async abortVideo(captureId: string): Promise<void> {
    this.sessions.delete(captureId);
  }

  private assertNotFailing(operation: FakeEngineFailure): void {
    if (this.failOn === operation) {
      throw new CaptureEngineError(`Falha simulada no motor de captura (${operation})`);
    }
  }
}
