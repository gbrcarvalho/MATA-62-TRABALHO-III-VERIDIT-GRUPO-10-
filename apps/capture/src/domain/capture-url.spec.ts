import { describe, expect, it } from 'vitest';
import { assertValidCaptureUrl } from './capture-url.js';
import { InvalidCaptureUrl } from './errors.js';

describe('assertValidCaptureUrl', () => {
  it('aceita http e https públicos e normaliza a URL', () => {
    expect(assertValidCaptureUrl('https://exemplo.com', false)).toBe('https://exemplo.com/');
    expect(assertValidCaptureUrl('http://8.8.8.8/pagina', false)).toBe('http://8.8.8.8/pagina');
  });

  it('rejeita formato inválido', () => {
    expect(() => assertValidCaptureUrl('não é url', false)).toThrow(InvalidCaptureUrl);
  });

  it('rejeita protocolos que não sejam http ou https', () => {
    expect(() => assertValidCaptureUrl('ftp://exemplo.com', false)).toThrow(/http ou https/);
    expect(() => assertValidCaptureUrl('file:///etc/passwd', false)).toThrow(/http ou https/);
  });

  it.each([
    'http://localhost:3000',
    'http://127.0.0.1',
    'http://10.1.2.3',
    'http://172.16.0.1',
    'http://172.31.255.1',
    'http://192.168.0.10',
    'http://169.254.169.254',
    'http://100.64.0.1',
    'http://[::1]/',
    'http://[fd00::1]/',
  ])('bloqueia host privado ou local: %s', (url) => {
    expect(() => assertValidCaptureUrl(url, false)).toThrow(/privado ou local/);
  });

  it('permite host privado quando explicitamente liberado', () => {
    expect(assertValidCaptureUrl('http://localhost:3000', true)).toBe('http://localhost:3000/');
  });

  it('não confunde 172.32.x.x com faixa privada', () => {
    expect(assertValidCaptureUrl('http://172.32.0.1', false)).toBe('http://172.32.0.1/');
  });
});
