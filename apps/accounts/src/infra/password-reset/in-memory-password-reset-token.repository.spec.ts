import { beforeEach, describe, expect, it, vi } from 'vitest';
import { PasswordResetToken } from '../../domain/password-reset.js';
import { InMemoryPasswordResetTokenRepository } from './in-memory-password-reset-token.repository.js';

describe('InMemoryPasswordResetTokenRepository', () => {
  let repository: InMemoryPasswordResetTokenRepository;

  const tokenFor = (
    tokenHash: string,
    userId = 'account-1',
    expiresInMs = 60 * 60 * 1000,
  ): PasswordResetToken => ({
    userId,
    tokenHash,
    expiresAt: new Date(Date.now() + expiresInMs),
  });

  beforeEach(() => {
    repository = new InMemoryPasswordResetTokenRepository();
  });

  it('saves and finds a token by hash', async () => {
    const token = tokenFor('hash-1');

    await repository.save(token);

    await expect(repository.findByTokenHash('hash-1')).resolves.toEqual(token);
  });

  it('returns undefined for an unknown hash', async () => {
    await expect(repository.findByTokenHash('missing')).resolves.toBeUndefined();
  });

  it('deletes all tokens from a user and keeps the others', async () => {
    await repository.save(tokenFor('hash-1', 'account-1'));
    await repository.save(tokenFor('hash-2', 'account-1'));
    await repository.save(tokenFor('hash-3', 'account-2'));

    await repository.deleteByUserId('account-1');

    await expect(repository.findByTokenHash('hash-1')).resolves.toBeUndefined();
    await expect(repository.findByTokenHash('hash-2')).resolves.toBeUndefined();
    await expect(repository.findByTokenHash('hash-3')).resolves.toBeDefined();
  });

  it('removes expired tokens when saving a new one', async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-01-01T12:00:00.000Z'));

    await repository.save(tokenFor('expired', 'account-1', -1));
    await repository.save(tokenFor('valid', 'account-2'));

    await expect(repository.findByTokenHash('expired')).resolves.toBeUndefined();
    await expect(repository.findByTokenHash('valid')).resolves.toBeDefined();

    vi.useRealTimers();
  });
});
