import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { CaptureEngineError } from '../../domain/errors.js';
import {
  PlaywrightCaptureEngine,
  type PlaywrightBrowser,
  type PlaywrightCdpSession,
  type PlaywrightContext,
  type PlaywrightModule,
  type PlaywrightPage,
  type ScreencastFrameParams,
} from './playwright-capture.engine.js';

function fakePage(videoPath?: string): PlaywrightPage {
  return {
    goto: async () => undefined,
    screenshot: async () => new Uint8Array([137, 80, 78, 71]),
    video: () => (videoPath ? { path: async () => videoPath } : null),
    mouse: {
      move: async () => undefined,
      down: async () => undefined,
      up: async () => undefined,
      click: async () => undefined,
      wheel: async () => undefined,
    },
    keyboard: {
      down: async () => undefined,
      up: async () => undefined,
      press: async () => undefined,
      insertText: async () => undefined,
    },
  };
}

type FakeCdp = PlaywrightCdpSession & { emitFrame(params: ScreencastFrameParams): void };

function fakeCdp(): FakeCdp {
  const listeners: Array<(params: ScreencastFrameParams) => void> = [];

  return {
    send: async () => undefined,
    on: (_event, listener) => {
      listeners.push(listener);
    },
    detach: async () => undefined,
    emitFrame: (params) => {
      for (const listener of listeners) listener(params);
    },
  };
}

function fakeContext(page: PlaywrightPage, cdp: PlaywrightCdpSession): PlaywrightContext {
  return {
    newPage: async () => page,
    newCDPSession: async () => cdp,
    close: async () => undefined,
  };
}

function fakeModule(
  page: PlaywrightPage,
  cdp: PlaywrightCdpSession = fakeCdp(),
): PlaywrightModule {
  const browser: PlaywrightBrowser = {
    newContext: async () => fakeContext(page, cdp),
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

  const options = () => ({ headless: true, timeoutMs: 1000, workDirectory, fps: 10 });

  it('tira print da sessão em PNG', async () => {
    const engine = new PlaywrightCaptureEngine(options(), async () => fakeModule(fakePage()));
    const session = await engine.openSession('capture-1', 'https://exemplo.com');

    const artifact = await session.screenshot();

    expect(artifact.mimeType).toBe('image/png');
    expect(artifact.bytes.length).toBe(4);
    await session.abort();
  });

  it('devolve o WebM quando a sessão é encerrada', async () => {
    const videoPath = join(workDirectory, 'video.webm');
    await writeFile(videoPath, Buffer.from('webm-bytes'));
    const engine = new PlaywrightCaptureEngine(options(), async () =>
      fakeModule(fakePage(videoPath)),
    );
    const session = await engine.openSession('capture-1', 'https://exemplo.com');

    const artifact = await session.close();

    expect(artifact?.mimeType).toBe('video/webm');
    expect(artifact?.bytes.toString()).toBe('webm-bytes');
    expect(engine.getSession('capture-1')).toBeUndefined();
  });

  it('encaminha frames do screencast para os ouvintes', async () => {
    const cdp = fakeCdp();
    const engine = new PlaywrightCaptureEngine(options(), async () =>
      fakeModule(fakePage(), cdp),
    );
    const session = await engine.openSession('capture-1', 'https://exemplo.com');
    const received: Buffer[] = [];
    session.onFrame((frame) => received.push(frame.data));

    cdp.emitFrame({ data: Buffer.from('jpeg').toString('base64'), sessionId: 1 });

    expect(received).toHaveLength(1);
    expect(received[0].toString()).toBe('jpeg');
    await session.abort();
  });

  it('aplica entradas de mouse, teclado e texto', async () => {
    const engine = new PlaywrightCaptureEngine(options(), async () => fakeModule(fakePage()));
    const session = await engine.openSession('capture-1', 'https://exemplo.com');

    await session.applyInput({ type: 'mouse', action: 'click', x: 10, y: 20 });
    await session.applyInput({ type: 'key', action: 'press', key: 'Enter' });
    await session.applyInput({ type: 'text', text: 'olá' });

    await session.abort();
  });

  it('explica como instalar quando o pacote Playwright não está disponível', async () => {
    const engine = new PlaywrightCaptureEngine(options(), async () => {
      throw new Error('Cannot find package');
    });

    await expect(engine.openSession('capture-1', 'https://exemplo.com')).rejects.toThrow(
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

    await expect(engine.openSession('capture-1', 'https://exemplo.com')).rejects.toThrow(
      CaptureEngineError,
    );
  });
});

describe.skipIf(!process.env.PLAYWRIGHT_E2E)('PlaywrightCaptureEngine (navegador real)', () => {
  it('tira print de uma página local em PNG com o Chromium instalado', async () => {
    const workDirectory = await mkdtemp(join(tmpdir(), 'capture-pw-real-'));

    try {
      const engine = new PlaywrightCaptureEngine({
        headless: true,
        timeoutMs: 30_000,
        workDirectory,
        fps: 10,
      });
      const session = await engine.openSession(
        'capture-real',
        'data:text/html,<h1>Veridit</h1>',
      );

      const artifact = await session.screenshot();

      expect(artifact.bytes.subarray(0, 4).toString('hex')).toBe('89504e47');
      await session.abort();
    } finally {
      await rm(workDirectory, { recursive: true, force: true });
    }
  }, 60_000);
});
