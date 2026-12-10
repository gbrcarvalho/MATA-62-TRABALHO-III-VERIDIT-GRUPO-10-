import { mkdir, readFile, rm } from 'node:fs/promises';
import { join } from 'node:path';
import { CaptureEngineError } from '../../domain/errors.js';
import { CaptureEngine, type CapturedArtifact } from '../../domain/ports/capture-engine.js';

export type PlaywrightBrowser = {
  newPage(): Promise<PlaywrightPage>;
  newContext(options: {
    recordVideo: { dir: string; size: { width: number; height: number } };
  }): Promise<PlaywrightContext>;
  close(): Promise<void>;
};

export type PlaywrightPage = {
  goto(url: string, options: { waitUntil: 'networkidle'; timeout: number }): Promise<unknown>;
  screenshot(options: { fullPage: boolean }): Promise<Uint8Array>;
  video(): { path(): Promise<string> } | null;
};

export type PlaywrightContext = {
  newPage(): Promise<PlaywrightPage>;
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
};

type VideoSession = {
  browser: PlaywrightBrowser;
  context: PlaywrightContext;
  page: PlaywrightPage;
  directory: string;
};

const INSTALL_HINT =
  'Playwright não instalado. Rode "pnpm --filter capture add playwright" e "pnpm --filter capture exec playwright install chromium".';

export class PlaywrightCaptureEngine extends CaptureEngine {
  private readonly sessions = new Map<string, VideoSession>();

  constructor(
    private readonly options: PlaywrightEngineOptions,
    private readonly loadModule: () => Promise<PlaywrightModule> = () => import('playwright'),
  ) {
    super();
  }

  async captureScreenshot(_captureId: string, url: string): Promise<CapturedArtifact> {
    const browser = await this.launch();

    try {
      const page = await browser.newPage();
      await this.navigate(page, url);
      const bytes = await page.screenshot({ fullPage: true });

      return { name: 'capture.png', mimeType: 'image/png', bytes: Buffer.from(bytes) };
    } catch (error) {
      throw this.failure('captura de tela', error);
    } finally {
      await browser.close().catch(() => undefined);
    }
  }

  async startVideo(captureId: string, url: string): Promise<void> {
    const directory = join(this.options.workDirectory, captureId);
    await mkdir(directory, { recursive: true });

    const browser = await this.launch();

    try {
      const context = await browser.newContext({
        recordVideo: { dir: directory, size: { width: 1280, height: 720 } },
      });
      const page = await context.newPage();
      await this.navigate(page, url);

      this.sessions.set(captureId, { browser, context, page, directory });
    } catch (error) {
      await browser.close().catch(() => undefined);
      await rm(directory, { recursive: true, force: true });
      throw this.failure('início da gravação', error);
    }
  }

  async stopVideo(captureId: string): Promise<CapturedArtifact> {
    const session = this.sessions.get(captureId);

    if (!session) throw new CaptureEngineError('Sessão de gravação não encontrada');

    this.sessions.delete(captureId);

    try {
      const video = session.page.video();
      await session.context.close();

      if (!video) throw new CaptureEngineError('Gravação sem arquivo de vídeo');

      const bytes = await readFile(await video.path());

      return { name: 'capture.webm', mimeType: 'video/webm', bytes };
    } catch (error) {
      throw this.failure('encerramento da gravação', error);
    } finally {
      await session.browser.close().catch(() => undefined);
      await rm(session.directory, { recursive: true, force: true });
    }
  }

  async abortVideo(captureId: string): Promise<void> {
    const session = this.sessions.get(captureId);

    if (!session) return;

    this.sessions.delete(captureId);

    await session.context.close().catch(() => undefined);
    await session.browser.close().catch(() => undefined);
    await rm(session.directory, { recursive: true, force: true });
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

  private async navigate(page: PlaywrightPage, url: string): Promise<void> {
    await page.goto(url, { waitUntil: 'networkidle', timeout: this.options.timeoutMs });
  }

  private failure(step: string, error: unknown): CaptureEngineError {
    if (error instanceof CaptureEngineError) return error;

    const reason = error instanceof Error ? error.message : String(error);
    return new CaptureEngineError(`Falha na ${step}: ${reason}`);
  }
}
