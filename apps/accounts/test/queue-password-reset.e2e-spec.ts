import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { parseMessage } from '@veridit/contracts';
import { EmailQueuePublisher, InMemoryEmailQueuePublisher } from '@veridit/messaging';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';

import { AccountRepository } from '../src/domain/outbound-ports.js';
import { PASSWORD_RESET_REQUESTED_MESSAGE } from '../src/infra/password-reset/password-reset.controller.js';
import { FakeAccountsRepository } from './mock/fake-accounts.repository.js';

// O módulo lê a configuração no import. Qualquer provider que publica na fila
// serve; o publisher é substituído abaixo por um em memória, sem gravar em disco.
process.env.QUEUE_PROVIDER = 'filesystem';

const validCommon = (email: string) => ({
  name: 'Maria Silva',
  email,
  password: 'Senha@123',
  cpf: '123.456.789-09',
  type: 'COMMON',
});

describe('Password reset via queue (e2e)', () => {
  let app: INestApplication;
  let publisher: InMemoryEmailQueuePublisher;
  const accountsRepository = new FakeAccountsRepository();

  beforeAll(async () => {
    const { AccountsModule } = await import('../src/infra/accounts.module.js');
    publisher = new InMemoryEmailQueuePublisher({ warn: () => undefined });

    const moduleRef = await Test.createTestingModule({ imports: [AccountsModule] })
      .overrideProvider(AccountRepository)
      .useValue(accountsRepository)
      .overrideProvider(EmailQueuePublisher)
      .useValue(publisher)
      .compile();

    app = moduleRef.createNestApplication();
    await app.init();
  });

  beforeEach(() => {
    accountsRepository.reset();
    publisher.clear();
  });

  afterAll(async () => {
    await app.close();
  });

  const register = (payload: Record<string, unknown>) =>
    request(app.getHttpServer()).post('/accounts').send(payload);

  const forgot = (body: unknown) =>
    request(app.getHttpServer())
      .post('/auth/forgot-password')
      .send(body as object);

  it('publishes a valid reset message and returns 202', async () => {
    const account = validCommon('queue@example.com');
    expect((await register(account)).status).toBe(201);

    const res = await forgot({ email: account.email });

    expect(res.status).toBe(202);
    expect(res.body).toEqual({ message: PASSWORD_RESET_REQUESTED_MESSAGE });
    expect(publisher.published).toHaveLength(1);

    const message = publisher.published[0];
    expect(() => parseMessage(message)).not.toThrow();
    expect(message).toMatchObject({
      name: 'Maria Silva',
      email: 'queue@example.com',
      subject: 'Redefinição de senha — Veridit',
    });
    expect(message.content).toContain('http://localhost:3000/reset-password?token=');
  });

  it('publishes nothing for an unknown e-mail', async () => {
    const account = validCommon('known@example.com');
    expect((await register(account)).status).toBe(201);

    const existing = await forgot({ email: account.email });
    const unknown = await forgot({ email: 'nobody@example.com' });

    expect(unknown.status).toBe(202);
    expect(unknown.body).toEqual(existing.body);
    expect(publisher.published).toHaveLength(1);
  });

  it('keeps the 202 response neutral when publishing fails', async () => {
    const failureAccounts = new FakeAccountsRepository();
    const failingPublisher: EmailQueuePublisher = {
      publish: async () => {
        throw new Error('broker indisponível');
      },
      close: async () => undefined,
    };

    const { AccountsModule } = await import('../src/infra/accounts.module.js');
    const moduleRef = await Test.createTestingModule({ imports: [AccountsModule] })
      .overrideProvider(AccountRepository)
      .useValue(failureAccounts)
      .overrideProvider(EmailQueuePublisher)
      .useValue(failingPublisher)
      .compile();

    const failingApp = moduleRef.createNestApplication();
    await failingApp.init();

    try {
      const account = validCommon('failure@example.com');
      await request(failingApp.getHttpServer()).post('/accounts').send(account).expect(201);

      const res = await request(failingApp.getHttpServer())
        .post('/auth/forgot-password')
        .send({ email: account.email });

      expect(res.status).toBe(202);
      expect(res.body).toEqual({ message: PASSWORD_RESET_REQUESTED_MESSAGE });

      const unknown = await request(failingApp.getHttpServer())
        .post('/auth/forgot-password')
        .send({ email: 'nobody@example.com' });

      expect(unknown.status).toBe(202);
      expect(unknown.body).toEqual(res.body);
    } finally {
      await failingApp.close();
    }
  });
});
