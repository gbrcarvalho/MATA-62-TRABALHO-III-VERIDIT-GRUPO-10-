import { describe, expect, it } from 'vitest';
import {
  buildCaptureCompletedMessage,
  type CaptureCompletedEmailInput,
} from './capture-email-builders.js';
import { parseMessage } from './message-validation.js';

const base: CaptureCompletedEmailInput = {
  name: 'Maria',
  email: 'maria@example.com',
  kind: 'SCREENSHOT',
  title: 'Publicação',
  url: 'https://exemplo.com/post',
  startedAt: new Date('2026-12-08T12:00:00.000Z'),
  finishedAt: new Date('2026-12-08T12:00:02.000Z'),
  recordId: 'capture-1',
  artifact: { name: 'capture.png', size: 123, sha256: 'a'.repeat(64) },
};

describe('buildCaptureCompletedMessage', () => {
  it('gera o assunto de captura de tela', () => {
    const message = buildCaptureCompletedMessage(base);

    expect(message.subject).toBe('Captura de tela concluída — Publicação');
    expect(message.name).toBe('Maria');
    expect(message.email).toBe('maria@example.com');
  });

  it('gera o assunto de gravação para vídeo', () => {
    const message = buildCaptureCompletedMessage({ ...base, kind: 'VIDEO' });

    expect(message.subject).toBe('Gravação concluída — Publicação');
  });

  it('inclui o hash e o identificador do registro', () => {
    const message = buildCaptureCompletedMessage(base);

    expect(message.content).toContain('a'.repeat(64));
    expect(message.content).toContain('capture-1');
  });

  it('escapa título, URL e nome do usuário', () => {
    const message = buildCaptureCompletedMessage({
      ...base,
      name: '<script>x</script>',
      title: '<img src=x onerror=alert(1)>',
      url: 'https://exemplo.com/?a=1&b="2"',
    });

    expect(message.content).not.toContain('<script>');
    expect(message.content).not.toContain('<img');
    expect(message.content).toContain('&lt;img src=x onerror=alert(1)&gt;');
    expect(message.content).toContain('a=1&amp;b=&quot;2&quot;');
  });

  it('funciona sem artefato selado', () => {
    const message = buildCaptureCompletedMessage({ ...base, artifact: undefined });

    expect(message.content).not.toContain('SHA-256');
  });

  it('gera uma mensagem válida para o contrato da fila', () => {
    const message = buildCaptureCompletedMessage(base);

    expect(() => parseMessage(message)).not.toThrow();
  });
});
