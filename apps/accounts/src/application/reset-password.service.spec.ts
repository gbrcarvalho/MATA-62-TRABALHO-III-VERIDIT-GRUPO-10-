import { beforeEach, describe, expect, it } from 'vitest';
import { Account, UserType } from '../domain/account.js';
import { InvalidPasswordResetToken, WeakPassword } from '../domain/errors.js';
import { PASSWORD_RESET_TOKEN_TTL_MS } from '../domain/password-reset.js';
import { FakeAccountsRepository } from '../../test/mock/fake-accounts.repository.js';
import { FakePasswordHasher } from '../../test/mock/fake-password-hasher.js';
import { FakePasswordResetTokenGenerator } from '../../test/mock/fake-password-reset-token-generator.js';
import { FakePasswordResetTokenRepository } from '../../test/mock/fake-password-reset-token.repository.js';
import { ResetPasswordService } from './reset-password.service.js';

describe('ResetPasswordService', () => {
  let service: ResetPasswordService;
  let accountRepository: FakeAccountsRepository;
  let tokenRepository: FakePasswordResetTokenRepository;
  let tokenGenerator: FakePasswordResetTokenGenerator;
  let passwordHasher: FakePasswordHasher;

  const userId = 'account-1';
  const email = 'user@email.com';
  const currentPassword = 'Senha@123';

  const createToken = async (options: { expiresAt?: Date; ownerId?: string } = {}) => {
    const { token, tokenHash } = tokenGenerator.generate();

    await tokenRepository.save({
      userId: options.ownerId ?? userId,
      tokenHash,
      expiresAt: options.expiresAt ?? new Date(Date.now() + PASSWORD_RESET_TOKEN_TTL_MS),
    });

    return token;
  };

  beforeEach(async () => {
    accountRepository = new FakeAccountsRepository();
    tokenRepository = new FakePasswordResetTokenRepository();
    tokenGenerator = new FakePasswordResetTokenGenerator();
    passwordHasher = new FakePasswordHasher();

    await accountRepository.create(
      new Account(
        userId,
        'Maria Silva',
        email,
        `hashed:${currentPassword}`,
        '123.456.789-09',
        UserType.COMMON,
        {},
        new Date(),
      ),
    );

    service = new ResetPasswordService(
      accountRepository,
      tokenRepository,
      tokenGenerator,
      passwordHasher,
    );
  });

  it('updates the password and consumes the token', async () => {
    const token = await createToken();

    await service.execute({ token, password: 'NovaSenha@456' });

    const account = await accountRepository.findById(userId);
    expect(account?.passwordHash).toBe('hashed:NovaSenha@456');
    expect(await passwordHasher.compare('NovaSenha@456', account!.passwordHash)).toBe(true);
    expect(tokenRepository.tokens).toHaveLength(0);
  });

  it('rejects the reuse of a consumed token', async () => {
    const token = await createToken();
    await service.execute({ token, password: 'NovaSenha@456' });

    await expect(service.execute({ token, password: 'OutraSenha@789' })).rejects.toThrow(
      InvalidPasswordResetToken,
    );

    const account = await accountRepository.findById(userId);
    expect(account?.passwordHash).toBe('hashed:NovaSenha@456');
  });

  it('rejects an unknown token', async () => {
    await expect(
      service.execute({ token: 'unknown-token', password: 'NovaSenha@456' }),
    ).rejects.toThrow(InvalidPasswordResetToken);
  });

  it('rejects an expired token', async () => {
    const token = await createToken({ expiresAt: new Date(Date.now() - 1) });

    await expect(service.execute({ token, password: 'NovaSenha@456' })).rejects.toThrow(
      InvalidPasswordResetToken,
    );

    const account = await accountRepository.findById(userId);
    expect(account?.passwordHash).toBe(`hashed:${currentPassword}`);
  });

  it('rejects a token whose account no longer exists', async () => {
    const token = await createToken({ ownerId: 'missing-account' });

    await expect(service.execute({ token, password: 'NovaSenha@456' })).rejects.toThrow(
      InvalidPasswordResetToken,
    );
  });

  it('rejects a weak password without consuming the token', async () => {
    const token = await createToken();

    await expect(service.execute({ token, password: 'fraca' })).rejects.toThrow(WeakPassword);

    expect(tokenRepository.tokens).toHaveLength(1);
    const account = await accountRepository.findById(userId);
    expect(account?.passwordHash).toBe(`hashed:${currentPassword}`);
  });

  it('returns all the password policy reasons', async () => {
    const token = await createToken();

    await expect(service.execute({ token, password: 'fraca' })).rejects.toMatchObject({
      reasons: [
        'Password must be at least 8 characters long',
        'Password must contain at least one uppercase letter',
        'Password must contain at least one number',
        'Password must contain at least one special character',
      ],
    });
  });
});
