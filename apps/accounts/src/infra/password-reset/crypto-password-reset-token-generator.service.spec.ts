import { describe, expect, it } from 'vitest';
import { CryptoPasswordResetTokenGenerator } from './crypto-password-reset-token-generator.service.js';

describe('CryptoPasswordResetTokenGenerator', () => {
  const generator = new CryptoPasswordResetTokenGenerator();

  it('generates unique URL-safe tokens', () => {
    const tokens = new Set(Array.from({ length: 50 }, () => generator.generate().token));

    expect(tokens.size).toBe(50);
    for (const token of tokens) {
      expect(token).toMatch(/^[A-Za-z0-9_-]+$/);
      expect(Buffer.from(token, 'base64url')).toHaveLength(32);
    }
  });

  it('hashes tokens deterministically with SHA-256', () => {
    const { token, tokenHash } = generator.generate();

    expect(generator.hash(token)).toBe(tokenHash);
    expect(generator.hash(token)).toHaveLength(64);
    expect(generator.hash('abc')).toBe(
      'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad',
    );
  });

  it('does not expose the token in the hash', () => {
    const { token, tokenHash } = generator.generate();

    expect(tokenHash).not.toContain(token);
    expect(tokenHash).not.toBe(token);
  });
});
