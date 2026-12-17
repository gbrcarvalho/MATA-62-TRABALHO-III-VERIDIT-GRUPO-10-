import { describe, expect, it } from 'vitest';
import { CaptureEngineError } from '../../domain/errors.js';
import { FakeCaptureEngine } from './fake-capture.engine.js';

describe('FakeCaptureEngine', () => {
  it('gera um PNG válido para a captura de tela', async () => {
    const engine = new FakeCaptureEngine();
    const session = await engine.openSession('capture-1', 'https://exemplo.com');

    const artifact = await session.screenshot();

    expect(artifact.mimeType).toBe('image/png');
    expect(artifact.bytes.subarray(0, 8).toString('hex')).toBe('89504e470d0a1a0a');
  });

  it('gera um WebM sintético ao encerrar a sessão', async () => {
    const engine = new FakeCaptureEngine();
    const session = await engine.openSession('capture-1', 'https://exemplo.com');

    const artifact = await session.close();

    expect(artifact?.mimeType).toBe('video/webm');
    expect(engine.getSession('capture-1')).toBeUndefined();
    expect(await session.close()).toBeNull();
  });

  it('emite frames JPEG e registra entradas aplicadas', async () => {
    const engine = new FakeCaptureEngine();
    const session = await engine.openSession('capture-1', 'https://exemplo.com');
    const frames: string[] = [];
    const unsubscribe = session.onFrame((frame) => frames.push(frame.mimeType));

    await session.applyInput({ type: 'text', text: 'olá' });
    unsubscribe();

    expect(frames).toEqual(['image/jpeg']);
    expect((session as unknown as { inputs: unknown[] }).inputs).toHaveLength(1);
  });

  it('simula falha quando configurado', async () => {
    const engine = new FakeCaptureEngine();
    const session = await engine.openSession('capture-1', 'https://exemplo.com');
    engine.failOn = 'screenshot';

    await expect(session.screenshot()).rejects.toThrow(CaptureEngineError);
  });

  it('abre a mesma sessão ao reanexar o mesmo captureId', async () => {
    const engine = new FakeCaptureEngine();
    const first = await engine.openSession('capture-1', 'https://exemplo.com');
    const again = await engine.openSession('capture-1', 'https://exemplo.com');

    expect(again).toBe(first);
  });
});
