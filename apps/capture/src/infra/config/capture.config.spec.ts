import { describe, expect, it, vi } from 'vitest';
import { loadCaptureConfig } from './capture.config.js';

const SECRET = 'test-integrity-secret-with-at-least-32-chars';

describe('loadCaptureConfig', () => {
  it('aplica os padrões de desenvolvimento', () => {
    const config = loadCaptureConfig({ NODE_ENV: 'test' });

    expect(config.port).toBe(3005);
    expect(config.engine).toBe('fake');
    expect(config.maxDurationMinutes).toBe(10);
    expect(config.reconcileIntervalMinutes).toBe(5);
    expect(config.creditsServiceUrl).toBe('http://localhost:3003');
    expect(config.allowPrivateUrls).toBe(false);
    expect(config.usingDefaultIntegritySecret).toBe(true);
    expect(config.queue.provider).toBe('memory');
  });

  it('usa o segredo informado e marca que não é o padrão', () => {
    const config = loadCaptureConfig({ NODE_ENV: 'test', INTEGRITY_SIGNING_SECRET: SECRET });

    expect(config.integritySecret).toBe(SECRET);
    expect(config.usingDefaultIntegritySecret).toBe(false);
  });

  it('rejeita segredo de integridade curto', () => {
    expect(() =>
      loadCaptureConfig({ NODE_ENV: 'test', INTEGRITY_SIGNING_SECRET: 'curto' }),
    ).toThrow(/no mínimo 32/);
  });

  it('exige segredo de integridade em produção', () => {
    expect(() =>
      loadCaptureConfig({
        NODE_ENV: 'production',
        QUEUE_PROVIDER: 'rabbitmq',
        RABBITMQ_URL: 'amqp://x',
      }),
    ).toThrow(/obrigatória em produção/);
  });

  it('rejeita engine desconhecida', () => {
    expect(() => loadCaptureConfig({ NODE_ENV: 'test', CAPTURE_ENGINE: 'selenium' })).toThrow(
      /CAPTURE_ENGINE inválido/,
    );
  });

  it('aceita o engine playwright', () => {
    const config = loadCaptureConfig({ NODE_ENV: 'test', CAPTURE_ENGINE: 'playwright' });

    expect(config.engine).toBe('playwright');
  });

  it('rejeita duração máxima que não seja inteiro positivo', () => {
    expect(() =>
      loadCaptureConfig({ NODE_ENV: 'test', CAPTURE_MAX_DURATION_MINUTES: '0' }),
    ).toThrow(/CAPTURE_MAX_DURATION_MINUTES inválido/);
  });

  it('avisa quando usa o segredo de desenvolvimento fora de testes', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});

    loadCaptureConfig({ NODE_ENV: 'development' });

    expect(warn).toHaveBeenCalledWith(expect.stringContaining('segredo de desenvolvimento'));
    warn.mockRestore();
  });
});
