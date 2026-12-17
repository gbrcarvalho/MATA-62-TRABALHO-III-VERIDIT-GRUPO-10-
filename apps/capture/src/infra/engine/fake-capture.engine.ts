import { CaptureEngineError } from '../../domain/errors.js';
import { CaptureEngine } from '../../domain/ports/capture-engine.js';
import {
  RemoteBrowserSession,
  type SessionArtifact,
  type SessionFrame,
  type SessionInput,
} from '../../domain/ports/remote-browser-session.js';

const PNG_1X1 = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==',
  'base64',
);

const JPEG_1X1 = Buffer.from(
  '/9j/4AAQSkZJRgABAQEAYABgAAD/2wBDAAgGBgcGBQgHBwcJCQgKDBQNDAsLDBkSEw8UHRofHh0aHBwgJC4nICIsIxwcKDcpLDAxNDQ0Hyc5PTgyPC4zNDL/wAALCAABAAEBAREA/8QAFAABAAAAAAAAAAAAAAAAAAAACf/EABQQAQAAAAAAAAAAAAAAAAAAAAD/2gAIAQEAAD8AVN//2Q==',
  'base64',
);

const SYNTHETIC_WEBM = Buffer.from(
  ['1a45dfa3', '9f4286', '814201', '4281', '01', '4287', '81', '02'].join(''),
  'hex',
);

export type FakeEngineFailure = 'open' | 'screenshot' | 'close' | 'input';

export class FakeCaptureEngine extends CaptureEngine {
  failOn: FakeEngineFailure | null = null;

  private readonly sessions = new Map<string, FakeRemoteBrowserSession>();

  async openSession(captureId: string, url: string): Promise<RemoteBrowserSession> {
    this.assertNotFailing('open');

    const existing = this.sessions.get(captureId);
    if (existing) return existing;

    const session = new FakeRemoteBrowserSession(
      captureId,
      url,
      () => this.failOn,
      () => this.sessions.delete(captureId),
    );
    this.sessions.set(captureId, session);

    return session;
  }

  getSession(captureId: string): RemoteBrowserSession | undefined {
    return this.sessions.get(captureId);
  }

  async abortAll(): Promise<void> {
    const sessions = [...this.sessions.values()];
    this.sessions.clear();

    for (const session of sessions) {
      await session.abort();
    }
  }

  private assertNotFailing(operation: FakeEngineFailure): void {
    if (this.failOn === operation) {
      throw new CaptureEngineError(`Falha simulada no motor de captura (${operation})`);
    }
  }
}

export class FakeRemoteBrowserSession extends RemoteBrowserSession {
  readonly startedAt = new Date();
  readonly viewport = { width: 1280, height: 720 };
  readonly inputs: SessionInput[] = [];

  private readonly listeners = new Set<(frame: SessionFrame) => void>();
  private finished = false;

  constructor(
    readonly captureId: string,
    readonly url: string,
    private readonly failure: () => FakeEngineFailure | null,
    private readonly onFinished: () => void,
  ) {
    super();
  }

  async screenshot(): Promise<SessionArtifact> {
    this.assertNotFailing('screenshot');

    return { mimeType: 'image/png', bytes: PNG_1X1 };
  }

  elapsedMs(): number {
    return Math.max(0, Date.now() - this.startedAt.getTime());
  }

  async applyInput(input: SessionInput): Promise<void> {
    this.assertNotFailing('input');
    this.inputs.push(input);
  }

  onFrame(listener: (frame: SessionFrame) => void): () => void {
    this.listeners.add(listener);
    listener({
      mimeType: 'image/jpeg',
      data: JPEG_1X1,
      width: this.viewport.width,
      height: this.viewport.height,
    });

    return () => {
      this.listeners.delete(listener);
    };
  }

  async close(): Promise<SessionArtifact | null> {
    if (this.finished) return null;
    this.finished = true;
    this.listeners.clear();
    this.assertNotFailing('close');
    this.onFinished();

    return { mimeType: 'video/webm', bytes: SYNTHETIC_WEBM };
  }

  async abort(): Promise<void> {
    if (this.finished) return;
    this.finished = true;
    this.listeners.clear();
    this.onFinished();
  }

  private assertNotFailing(operation: FakeEngineFailure): void {
    if (this.failure() === operation) {
      throw new CaptureEngineError(`Falha simulada no motor de captura (${operation})`);
    }
  }
}
