import { mkdir, readFile, rm } from 'node:fs/promises';
import { join } from 'node:path';
import { assertValidCaptureUrl } from '../../domain/capture-url.js';
import { CaptureEngineError } from '../../domain/errors.js';
import { CaptureEngine } from '../../domain/ports/capture-engine.js';
import {
  RemoteBrowserSession,
  type KeyInput,
  type MouseInput,
  type SessionArtifact,
  type SessionFrame,
  type SessionInput,
} from '../../domain/ports/remote-browser-session.js';

export const SESSION_VIEWPORT = { width: 1280, height: 720 } as const;

export type PlaywrightButton = 'left' | 'right' | 'middle';

export type PlaywrightVideo = {
  path(): Promise<string>;
};

export type PlaywrightMouse = {
  move(x: number, y: number): Promise<void>;
  down(options?: { button?: PlaywrightButton }): Promise<void>;
  up(options?: { button?: PlaywrightButton }): Promise<void>;
  click(
    x: number,
    y: number,
    options?: { button?: PlaywrightButton; clickCount?: number },
  ): Promise<void>;
  wheel(deltaX: number, deltaY: number): Promise<void>;
};

export type PlaywrightKeyboard = {
  down(key: string): Promise<void>;
  up(key: string): Promise<void>;
  press(key: string): Promise<void>;
  insertText(text: string): Promise<void>;
};

export type PlaywrightPopup = {
  close(): Promise<void>;
};

export type PlaywrightPage = {
  goto(url: string, options: { waitUntil: 'load'; timeout: number }): Promise<unknown>;
  screenshot(options: { fullPage: boolean }): Promise<Uint8Array>;
  video(): PlaywrightVideo | null;
  mouse: PlaywrightMouse;
  keyboard: PlaywrightKeyboard;
  on?(event: 'popup', listener: (popup: PlaywrightPopup) => void): void;
};

export type ScreencastFrameParams = {
  data: string;
  sessionId: number;
  metadata?: { deviceWidth?: number; deviceHeight?: number };
};

export type PlaywrightCdpSession = {
  send(method: string, params?: Record<string, unknown>): Promise<unknown>;
  on(event: 'Page.screencastFrame', listener: (params: ScreencastFrameParams) => void): void;
  detach(): Promise<void>;
};

export type PlaywrightRequest = {
  url(): string;
  isNavigationRequest(): boolean;
};

export type PlaywrightRoute = {
  request(): PlaywrightRequest;
  continue(): Promise<void>;
  abort(): Promise<void>;
};

export type PlaywrightContext = {
  newPage(): Promise<PlaywrightPage>;
  newCDPSession(page: PlaywrightPage): Promise<PlaywrightCdpSession>;
  route?(
    url: string,
    handler: (route: PlaywrightRoute) => Promise<void> | void,
  ): Promise<void>;
  close(): Promise<void>;
};

export type PlaywrightBrowser = {
  newContext(options: {
    recordVideo: { dir: string; size: { width: number; height: number } };
    viewport: { width: number; height: number };
    acceptDownloads?: boolean;
  }): Promise<PlaywrightContext>;
  close(): Promise<void>;
};

export type PlaywrightModule = {
  chromium: {
    launch(options: { headless: boolean }): Promise<PlaywrightBrowser>;
  };
};

export type PlaywrightEngineOptions = {
  headless: boolean;
  timeoutMs: number;
  workDirectory: string;
  fps: number;
  allowPrivateUrls?: boolean;
};

const INSTALL_HINT =
  'Playwright não instalado. Rode "pnpm --filter capture add playwright" e "pnpm --filter capture exec playwright install chromium".';

const SCREENCAST_QUALITY = 70;

type FrameListener = (frame: SessionFrame) => void;

class PlaywrightSession extends RemoteBrowserSession {
  readonly viewport = SESSION_VIEWPORT;
  readonly startedAt = new Date();

  private readonly listeners = new Set<FrameListener>();
  private readonly video: PlaywrightVideo | null;
  private lastFrameAt = 0;
  private streaming = false;
  private finished = false;

  constructor(
    readonly captureId: string,
    private readonly browser: PlaywrightBrowser,
    private readonly context: PlaywrightContext,
    private readonly page: PlaywrightPage,
    private readonly cdp: PlaywrightCdpSession,
    private readonly directory: string,
    private readonly fps: number,
    private readonly onFinished: () => void,
  ) {
    super();
    this.video = page.video();
  }

  async startStreaming(): Promise<void> {
    if (this.streaming) return;

    this.cdp.on('Page.screencastFrame', (frame) => {
      void this.cdp
        .send('Page.screencastFrameAck', { sessionId: frame.sessionId })
        .catch(() => undefined);

      const now = Date.now();
      const minInterval = Math.floor(1000 / this.fps);
      if (now - this.lastFrameAt < minInterval) return;
      this.lastFrameAt = now;

      if (this.listeners.size === 0) return;

      const payload: SessionFrame = {
        mimeType: 'image/jpeg',
        data: Buffer.from(frame.data, 'base64'),
        width: frame.metadata?.deviceWidth ?? this.viewport.width,
        height: frame.metadata?.deviceHeight ?? this.viewport.height,
      };

      for (const listener of this.listeners) listener(payload);
    });

    await this.cdp.send('Page.startScreencast', {
      format: 'jpeg',
      quality: SCREENCAST_QUALITY,
      maxWidth: this.viewport.width,
      maxHeight: this.viewport.height,
      everyNthFrame: 1,
    });
    this.streaming = true;
  }

  async screenshot(): Promise<SessionArtifact> {
    const bytes = await this.page.screenshot({ fullPage: false });

    return { mimeType: 'image/png', bytes: Buffer.from(bytes) };
  }

  elapsedMs(): number {
    return Math.max(0, Date.now() - this.startedAt.getTime());
  }

  async applyInput(input: SessionInput): Promise<void> {
    if (input.type === 'mouse') {
      await this.applyMouse(input);
      return;
    }

    if (input.type === 'key') {
      await this.applyKey(input);
      return;
    }

    await this.page.keyboard.insertText(input.text);
  }

  onFrame(listener: FrameListener): () => void {
    this.listeners.add(listener);

    return () => {
      this.listeners.delete(listener);
    };
  }

  async close(): Promise<SessionArtifact | null> {
    if (this.finished) return null;
    this.finished = true;
    this.listeners.clear();

    const video = this.video;

    try {
      await this.stopStreaming();
      await this.context.close();

      if (!video) return null;

      const bytes = await readFile(await video.path());

      return { mimeType: 'video/webm', bytes };
    } finally {
      await this.dispose();
    }
  }

  async abort(): Promise<void> {
    if (this.finished) return;
    this.finished = true;
    this.listeners.clear();

    await this.stopStreaming();
    await this.context.close().catch(() => undefined);
    await this.dispose();
  }

  private async applyMouse(input: MouseInput): Promise<void> {
    const button = input.button ?? 'left';

    switch (input.action) {
      case 'move':
        await this.page.mouse.move(input.x, input.y);
        return;
      case 'down':
        await this.page.mouse.move(input.x, input.y);
        await this.page.mouse.down({ button });
        return;
      case 'up':
        await this.page.mouse.move(input.x, input.y);
        await this.page.mouse.up({ button });
        return;
      case 'click':
        await this.page.mouse.click(input.x, input.y, {
          button,
          clickCount: input.clickCount ?? 1,
        });
        return;
      case 'wheel':
        await this.page.mouse.move(input.x, input.y);
        await this.page.mouse.wheel(input.deltaX ?? 0, input.deltaY ?? 0);
        return;
    }
  }

  private async applyKey(input: KeyInput): Promise<void> {
    switch (input.action) {
      case 'down':
        await this.page.keyboard.down(input.key);
        return;
      case 'up':
        await this.page.keyboard.up(input.key);
        return;
      case 'press':
        await this.page.keyboard.press(input.key);
        return;
    }
  }

  private async stopStreaming(): Promise<void> {
    if (this.streaming) {
      await this.cdp.send('Page.stopScreencast').catch(() => undefined);
      this.streaming = false;
    }

    await this.cdp.detach().catch(() => undefined);
  }

  private async dispose(): Promise<void> {
    await this.browser.close().catch(() => undefined);
    await rm(this.directory, { recursive: true, force: true }).catch(() => undefined);
    this.onFinished();
  }
}

export class PlaywrightCaptureEngine extends CaptureEngine {
  private readonly sessions = new Map<string, PlaywrightSession>();

  constructor(
    private readonly options: PlaywrightEngineOptions,
    private readonly loadModule: () => Promise<PlaywrightModule> = async () =>
      (await import('playwright')) as unknown as PlaywrightModule,
  ) {
    super();
  }

  async openSession(captureId: string, url: string): Promise<RemoteBrowserSession> {
    const existing = this.sessions.get(captureId);
    if (existing) return existing;

    const directory = join(this.options.workDirectory, captureId);
    await mkdir(directory, { recursive: true });

    const browser = await this.launch();

    try {
      const context = await browser.newContext({
        recordVideo: { dir: directory, size: SESSION_VIEWPORT },
        viewport: SESSION_VIEWPORT,
        acceptDownloads: false,
      });
      await this.installNavigationGuard(context);
      const page = await context.newPage();
      page.on?.('popup', (popup) => {
        void popup.close().catch(() => undefined);
      });
      await page.goto(url, { waitUntil: 'load', timeout: this.options.timeoutMs });
      const cdp = await context.newCDPSession(page);

      const session = new PlaywrightSession(
        captureId,
        browser,
        context,
        page,
        cdp,
        directory,
        this.options.fps,
        () => this.sessions.delete(captureId),
      );

      await session.startStreaming();
      this.sessions.set(captureId, session);

      return session;
    } catch (error) {
      await browser.close().catch(() => undefined);
      await rm(directory, { recursive: true, force: true }).catch(() => undefined);
      throw this.failure('abertura da sessão', error);
    }
  }

  getSession(captureId: string): RemoteBrowserSession | undefined {
    return this.sessions.get(captureId);
  }

  async abortAll(): Promise<void> {
    const sessions = [...this.sessions.values()];
    this.sessions.clear();

    for (const session of sessions) {
      await session.abort().catch(() => undefined);
    }
  }

  private async installNavigationGuard(context: PlaywrightContext): Promise<void> {
    if (!context.route) return;

    const allowPrivate = this.options.allowPrivateUrls ?? false;

    await context.route('**/*', async (route) => {
      const request = route.request();

      if (request.isNavigationRequest() && !isAllowedNavigation(request.url(), allowPrivate)) {
        await route.abort().catch(() => undefined);
        return;
      }

      await route.continue().catch(() => undefined);
    });
  }

  private async launch(): Promise<PlaywrightBrowser> {
    let module: PlaywrightModule;

    try {
      module = await this.loadModule();
    } catch {
      throw new CaptureEngineError(INSTALL_HINT);
    }

    try {
      return await module.chromium.launch({ headless: this.options.headless });
    } catch (error) {
      throw this.failure('abertura do navegador', error);
    }
  }

  private failure(step: string, error: unknown): CaptureEngineError {
    if (error instanceof CaptureEngineError) return error;

    const reason = error instanceof Error ? error.message : String(error);
    return new CaptureEngineError(`Falha na ${step}: ${reason}`);
  }
}

function isAllowedNavigation(url: string, allowPrivate: boolean): boolean {
  try {
    assertValidCaptureUrl(url, allowPrivate);
    return true;
  } catch {
    return false;
  }
}
