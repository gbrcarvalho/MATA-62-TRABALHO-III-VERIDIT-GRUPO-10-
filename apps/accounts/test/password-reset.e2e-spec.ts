import { Test } from '@nestjs/testing';
import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';

import { AccountsModule } from '../src/infra/accounts.module.js';
import {
  AccountRepository,
  PasswordResetNotifier,
  PasswordResetTokenGenerator,
  PasswordResetTokenRepository,
} from '../src/domain/outbound-ports.js';
import {
  PASSWORD_RESET_COMPLETED_MESSAGE,
  PASSWORD_RESET_REQUESTED_MESSAGE,
} from '../src/infra/password-reset/password-reset.controller.js';
import { FakeAccountsRepository } from './mock/fake-accounts.repository.js';
import { FakePasswordResetNotifier } from './mock/fake-password-reset-notifier.js';

const validCommon = (email = 'maria@example.com') => ({
  name: 'Maria Silva',
  email,
  password: 'Senha@123',
  cpf: '123.456.789-09',
  type: 'COMMON',
});

describe('Password reset (e2e)', () => {
  let app: INestApplication;
  let tokenRepository: PasswordResetTokenRepository;
  let tokenGenerator: PasswordResetTokenGenerator;

  const accountsRepository = new FakeAccountsRepository();
  const notifier = new FakePasswordResetNotifier();

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AccountsModule] })
      .overrideProvider(AccountRepository)
      .useValue(accountsRepository)
      .overrideProvider(PasswordResetNotifier)
      .useValue(notifier)
      .compile();

    app = moduleRef.createNestApplication();
    await app.init();

    tokenRepository = app.get(PasswordResetTokenRepository);
    tokenGenerator = app.get(PasswordResetTokenGenerator);
  });

  beforeEach(() => {
    accountsRepository.reset();
    notifier.reset();
  });

  afterAll(async () => {
    await app.close();
  });

  const register = async (payload: Record<string, unknown>) => {
    const res = await request(app.getHttpServer()).post('/accounts').send(payload);
    expect(res.status).toBe(201);
    return res.body as { id: string; email: string };
  };

  const forgot = (body: unknown) =>
    request(app.getHttpServer())
      .post('/auth/forgot-password')
      .send(body as object);

  const reset = (body: unknown) =>
    request(app.getHttpServer())
      .post('/auth/reset-password')
      .send(body as object);

  const login = (body: unknown) =>
    request(app.getHttpServer())
      .post('/auth/login')
      .send(body as object);

  describe('POST /auth/forgot-password', () => {
    it('returns 202 and sends a link for an existing e-mail', async () => {
      const account = await register(validCommon());

      const res = await forgot({ email: account.email });

      expect(res.status).toBe(202);
      expect(res.body).toEqual({ message: PASSWORD_RESET_REQUESTED_MESSAGE });
      expect(notifier.messages).toHaveLength(1);
      expect(notifier.lastMessage).toMatchObject({
        to: account.email,
        token: expect.any(String),
        expiresAt: expect.any(Date),
      });
    });

    it('returns the same response for an unknown e-mail and sends nothing', async () => {
      const account = await register(validCommon());
      const existing = await forgot({ email: account.email });
      const unknown = await forgot({ email: 'nobody@example.com' });

      expect(unknown.status).toBe(202);
      expect(unknown.body).toEqual(existing.body);
      expect(notifier.messages).toHaveLength(1);
    });

    it('returns 400 for an invalid e-mail', async () => {
      const res = await forgot({ email: 'not-an-email' });

      expect(res.status).toBe(400);
      expect(res.body.message).toEqual(expect.any(Array));
      expect(notifier.messages).toHaveLength(0);
    });

    it('returns 400 when the e-mail is missing', async () => {
      const res = await forgot({});

      expect(res.status).toBe(400);
    });
  });

  describe('POST /auth/reset-password', () => {
    it('updates the password with a valid token and consumes it', async () => {
      const account = await register(validCommon());
      await forgot({ email: account.email });
      const token = notifier.lastMessage!.token;

      const res = await reset({ token, password: 'NovaSenha@456' });

      expect(res.status).toBe(200);
      expect(res.body).toEqual({ message: PASSWORD_RESET_COMPLETED_MESSAGE });

      const oldLogin = await login({ email: account.email, password: 'Senha@123' });
      expect(oldLogin.status).toBe(401);

      const newLogin = await login({ email: account.email, password: 'NovaSenha@456' });
      expect(newLogin.status).toBe(200);
    });

    it('returns 400 for an invalid token', async () => {
      const res = await reset({ token: 'invalid-token', password: 'NovaSenha@456' });

      expect(res.status).toBe(400);
      expect(res.body.message).toBe('Invalid or expired password reset token');
    });

    it('returns 400 for an expired token and keeps the current password', async () => {
      const account = await register(validCommon());
      await forgot({ email: account.email });
      const token = notifier.lastMessage!.token;

      await tokenRepository.deleteByUserId(account.id);
      await tokenRepository.save({
        userId: account.id,
        tokenHash: tokenGenerator.hash(token),
        expiresAt: new Date(Date.now() - 1000),
      });

      const res = await reset({ token, password: 'NovaSenha@456' });

      expect(res.status).toBe(400);
      expect(res.body.message).toBe('Invalid or expired password reset token');

      const originalLogin = await login({ email: account.email, password: 'Senha@123' });
      expect(originalLogin.status).toBe(200);
    });

    it('returns 422 for a weak password without consuming the token', async () => {
      const account = await register(validCommon());
      await forgot({ email: account.email });
      const token = notifier.lastMessage!.token;

      const weak = await reset({ token, password: 'fraca' });

      expect(weak.status).toBe(422);
      expect(weak.body.message).toEqual(expect.any(Array));
      expect(weak.body.message.length).toBeGreaterThan(0);

      const retry = await reset({ token, password: 'NovaSenha@456' });
      expect(retry.status).toBe(200);
    });

    it('returns 400 when reusing an already consumed token', async () => {
      const account = await register(validCommon());
      await forgot({ email: account.email });
      const token = notifier.lastMessage!.token;

      const first = await reset({ token, password: 'NovaSenha@456' });
      expect(first.status).toBe(200);

      const reuse = await reset({ token, password: 'OutraSenha@789' });

      expect(reuse.status).toBe(400);
      expect(reuse.body.message).toBe('Invalid or expired password reset token');

      const loginWithFirstPassword = await login({
        email: account.email,
        password: 'NovaSenha@456',
      });
      expect(loginWithFirstPassword.status).toBe(200);
    });

    it.each(['token', 'password'])('returns 400 when "%s" is missing', async (field) => {
      const body: Record<string, unknown> = { token: 'token', password: 'NovaSenha@456' };
      delete body[field];

      const res = await reset(body);

      expect(res.status).toBe(400);
      expect(res.body.message).toEqual(expect.any(Array));
    });
  });
});
