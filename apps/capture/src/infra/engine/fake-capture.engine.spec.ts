import { describe, expect, it } from 'vitest';
import { CaptureEngineError } from '../../domain/errors.js';
import { FakeCaptureEngine } from './fake-capture.engine.js';

describe('FakeCaptureEngine', () => {
  it('gera um PNG válido para a captura de tela', async () => {
    const engine = new FakeCaptureEngine();

    const artifact = await engine.captureScreenshot();

    expect(artifact.name).toBe('capture.png');
    expect(artifact.mimeType).toBe('image/png');
    expect(artifact.bytes.subarray(0, 8).toString('hex')).toBe('89504e470d0a1a0a');
  });

  it('gera um MP4 sintético ao encerrar a gravação', async () => {
    const engine = new FakeCaptureEngine();
    await engine.startVideo('capture-1', 'https://exemplo.com');

    const artifact = await engine.stopVideo('capture-1');

    expect(artifact.name).toBe('capture.mp4');
    expect(artifact.mimeType).toBe('video/mp4');
    expect(artifact.bytes.subarray(4, 8).toString('ascii')).toBe('ftyp');
  });

  it('rejeita encerrar uma gravação que não foi iniciada', async () => {
    const engine = new FakeCaptureEngine();

    await expect(engine.stopVideo('inexistente')).rejects.toThrow(CaptureEngineError);
  });

  it('simula falha quando configurado', async () => {
    const engine = new FakeCaptureEngine();
    engine.failOn = 'screenshot';

    await expect(engine.captureScreenshot()).rejects.toThrow(CaptureEngineError);
  });
});
