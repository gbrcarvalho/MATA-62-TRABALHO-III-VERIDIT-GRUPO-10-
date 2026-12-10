import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { CaptureEngineError } from '../../domain/errors.js';
import {
  PlaywrightCaptureEngine,
  type PlaywrightBrowser,
  type PlaywrightContext,
  type PlaywrightModule,
  type PlaywrightPage,
} from './playwright-capture.engine.js';

function fakePage(videoPath?: string): PlaywrightPage {
  return {
    goto: async () => undefined,
    screenshot: async () => new Uint8Array([137, 80, 78, 71]),
    video: () => (videoPath ? { path: async () => videoPath } : null),
  };
}

function fakeContext(page: PlaywrightPage): PlaywrightContext {
  return {
    newPage: async () => page,
    close: async () => undefined,
  };
}

function fakeModule(page: PlaywrightPage): PlaywrightModule {
  const browser: PlaywrightBrowser = {
    newPage: async () => page,
    newContext: async () => fakeContext(page),
    close: async () => undefined,
  };

  return { chromium: { launch: async () => browser } };
}

describe('PlaywrightCaptureEngine (módulo simulado)', () => {
  let workDirectory: string;

  beforeEach(async () => {
    workDirectory = await mkdtemp(join(tmpdir(), 'capture-pw-'));
  });

  afterEach(async () => {
    await rm(workDirectory, { recursive: true, force: true });
  });

  const options = () => ({ headless: true, timeoutMs: 1000, workDirectory });

  it('captura a tela inteira em PNG', async () => {
    const engine = new PlaywrightCaptureEngine(options(), async () => fakeModule(fakePage()));

    const artifact = await engine.captureScreenshot('capture-1', 'https://exemplo.com');

    expect(artifact).toMatchObject({ name: 'capture.png', mimeType: 'image/png' });
    expect(artifact.bytes.length).toBe(4);
  });

  it('grava e devolve o WebM quando a gravação termina', async () => {
    const videoPath = join(workDirectory, 'video.webm');
    await writeFile(videoPath, Buffer.from('webm-bytes'));
    const engine = new PlaywrightCaptureEngine(options(), async () =>
      fakeModule(fakePage(videoPath)),
    );

    await engine.startVideo('capture-1', 'https://exemplo.com');
    const artifact = await engine.stopVideo('capture-1');

    expect(artifact).toMatchObject({ name: 'capture.webm', mimeType: 'video/webm' });
    expect(artifact.bytes.toString()).toBe('webm-bytes');
  });

  it('recusa encerrar gravação que não foi iniciada', async () => {
    const engine = new PlaywrightCaptureEngine(options(), async () => fakeModule(fakePage()));

    await expect(engine.stopVideo('inexistente')).rejects.toThrow(CaptureEngineError);
  });

  it('explica como instalar quando o pacote Playwright não está disponível', async () => {
    const engine = new PlaywrightCaptureEngine(options(), async () => {
      throw new Error('Cannot find package');
    });

    await expect(engine.captureScreenshot('capture-1', 'https://exemplo.com')).rejects.toThrow(
      /Playwright não instalado/,
    );
  });

  it('traduz falha de navegação em CaptureEngineError', async () => {
    const failingPage: PlaywrightPage = {
      ...fakePage(),
      goto: async () => {
        throw new Error('net::ERR_NAME_NOT_RESOLVED');
      },
    };
    const engine = new PlaywrightCaptureEngine(options(), async () => fakeModule(failingPage));

    await expect(engine.captureScreenshot('capture-1', 'https://exemplo.com')).rejects.toThrow(
      CaptureEngineError,
    );
  });
});

describe.skipIf(!process.env.PLAYWRIGHT_E2E)('PlaywrightCaptureEngine (navegador real)', () => {
  it('captura uma página local em PNG com o Chromium instalado', async () => {
    const workDirectory = await mkdtemp(join(tmpdir(), 'capture-pw-real-'));

    try {
      const engine = new PlaywrightCaptureEngine({
        headless: true,
        timeoutMs: 30_000,
        workDirectory,
      });

      const artifact = await engine.captureScreenshot(
        'capture-real',
        'data:text/html,<h1>Veridit</h1>',
      );

      expect(artifact.bytes.subarray(0, 4).toString('hex')).toBe('89504e47');
    } finally {
      await rm(workDirectory, { recursive: true, force: true });
    }
  }, 60_000);
});
