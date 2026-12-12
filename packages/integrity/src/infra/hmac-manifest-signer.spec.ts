import { describe, expect, it } from 'vitest';
import { HmacManifestSigner } from './hmac-manifest-signer.js';

const SECRET = 'test-integrity-secret-with-at-least-32-chars';

describe('HmacManifestSigner', () => {
  const signer = new HmacManifestSigner(SECRET);

  it('rejeita segredo ausente', () => {
    expect(() => new HmacManifestSigner('')).toThrow(/mín\. 32/);
  });

  it('rejeita segredo curto', () => {
    expect(() => new HmacManifestSigner('curto')).toThrow(/mín\. 32/);
  });

  it('gera assinatura hexadecimal de 64 caracteres', () => {
    expect(signer.sign('payload')).toMatch(/^[0-9a-f]{64}$/);
  });

  it('gera a mesma assinatura para o mesmo payload', () => {
    expect(signer.sign('payload')).toBe(signer.sign('payload'));
  });

  it('verifica uma assinatura válida', () => {
    const signature = signer.sign('payload');

    expect(signer.verify('payload', signature)).toBe(true);
  });

  it('rejeita assinatura de outro payload', () => {
    const signature = signer.sign('payload');

    expect(signer.verify('outro-payload', signature)).toBe(false);
  });

  it('rejeita assinatura feita com outro segredo', () => {
    const other = new HmacManifestSigner('outro-segredo-com-pelo-menos-32-caracteres');
    const signature = other.sign('payload');

    expect(signer.verify('payload', signature)).toBe(false);
  });

  it('rejeita assinatura de tamanho diferente', () => {
    expect(signer.verify('payload', 'abc')).toBe(false);
  });

  it('rejeita assinatura vazia', () => {
    expect(signer.verify('payload', '')).toBe(false);
  });
});
