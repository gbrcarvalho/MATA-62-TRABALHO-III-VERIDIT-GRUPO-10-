import { Logger } from '@nestjs/common';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Account, UserType } from '../domain/account.js';
import { PASSWORD_RESET_TOKEN_TTL_MS } from '../domain/password-reset.js';
import { FakeAccountsRepository } from '../../test/mock/fake-accounts.repository.js';
import { FakePasswordResetNotifier } from '../../test/mock/fake-password-reset-notifier.js';
import { FakePasswordResetTokenGenerator } from '../../test/mock/fake-password-reset-token-generator.js';
import { FakePasswordResetTokenRepository } from '../../test/mock/fake-password-reset-token.repository.js';
import { RequestPasswordResetService } from './request-password-reset.service.js';

describe('RequestPasswordResetService', () => {
  let service: RequestPasswordResetService;
  let accountRepository: FakeAccountsRepository;
  let tokenRepository: FakePasswordResetTokenRepository;
  let tokenGenerator: FakePasswordResetTokenGenerator;
  let notifier: FakePasswordResetNotifier;

  const userId = 'account-1';
  const email = 'user@email.com';

  beforeEach(async () => {
    accountRepository = new FakeAccountsRepository();
    tokenRepository = new FakePasswordResetTokenRepository();
    tokenGenerator = new FakePasswordResetTokenGenerator();
    notifier = new FakePasswordResetNotifier();

    await accountRepository.create(
      new Account(
        userId,
        'Maria Silva',
        email,
        'hashed:Senha@123',
        '123.456.789-09',
        UserType.COMMON,
        {},
        new Date(),
      ),
    );

    service = new RequestPasswordResetService(
      accountRepository,
      tokenRepository,
      tokenGenerator,
      notifier,
    );
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('creates a token and notifies the account e-mail', async () => {
    await service.execute({ email });

    expect(tokenRepository.tokens).toHaveLength(1);
    expect(tokenRepository.tokens[0]).toMatchObject({ userId });
    expect(notifier.lastMessage).toMatchObject({
      name: 'Maria Silva',
      to: email,
      token: 'reset-token-1',
    });
  });

  it('stores only the token hash', async () => {
    await service.execute({ email });

    const stored = tokenRepository.tokens[0];
    expect(stored.tokenHash).toBe('hashed:reset-token-1');
    expect(stored.tokenHash).not.toBe(notifier.lastMessage?.token);
    expect(Object.values(stored)).not.toContain('reset-token-1');
  });

  it('sets the token expiration to one hour from now', async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-01-01T12:00:00.000Z'));

    await service.execute({ email });

    expect(tokenRepository.tokens[0].expiresAt).toEqual(
      new Date(new Date('2026-01-01T12:00:00.000Z').getTime() + PASSWORD_RESET_TOKEN_TTL_MS),
    );
    expect(PASSWORD_RESET_TOKEN_TTL_MS).toBe(60 * 60 * 1000);
  });

  it('normalizes the e-mail before searching', async () => {
    const findByEmail = vi.spyOn(accountRepository, 'findByEmail');

    await service.execute({ email: '  USER@EMAIL.COM ' });

    expect(findByEmail).toHaveBeenCalledWith(email);
    expect(tokenRepository.tokens).toHaveLength(1);
  });

  it('does nothing when the e-mail does not exist', async () => {
    const findByEmail = vi.spyOn(accountRepository, 'findByEmail');
    const deleteByUserId = vi.spyOn(tokenRepository, 'deleteByUserId');

    await service.execute({ email: 'nobody@email.com' });

    expect(findByEmail).toHaveBeenCalledWith('nobody@email.com');
    expect(deleteByUserId).not.toHaveBeenCalled();
    expect(tokenRepository.tokens).toHaveLength(0);
    expect(notifier.messages).toHaveLength(0);
  });

  it('invalidates the previous token before creating a new one', async () => {
    await service.execute({ email });
    const firstHash = tokenRepository.tokens[0].tokenHash;

    await service.execute({ email });

    expect(tokenRepository.deletedUserIds).toContain(userId);
    expect(tokenRepository.tokens).toHaveLength(1);
    expect(tokenRepository.tokens[0].tokenHash).not.toBe(firstHash);
    expect(notifier.messages).toHaveLength(2);
  });

  it('does not throw when the notifier fails', async () => {
    notifier.shouldFail = true;

    await expect(service.execute({ email })).resolves.toBeUndefined();
    expect(tokenRepository.tokens).toHaveLength(1);
  });

  it('logs the notifier failure without leaking the e-mail or token', async () => {
    notifier.shouldFail = true;
    const warn = vi.spyOn(Logger.prototype, 'warn').mockImplementation(() => undefined);

    try {
      await service.execute({ email });

      expect(warn).toHaveBeenCalledTimes(1);
      const logged = String(warn.mock.calls[0][0]);
      expect(logged).not.toContain(email);
      expect(logged).not.toContain('reset-token');
    } finally {
      warn.mockRestore();
    }
  });
});
