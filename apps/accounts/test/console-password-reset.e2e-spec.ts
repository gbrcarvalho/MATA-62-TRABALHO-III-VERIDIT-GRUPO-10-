import { Logger, type INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { EmailQueuePublisher } from '@veridit/messaging';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

import { AccountRepository, PasswordResetNotifier } from '../src/domain/outbound-ports.js';
import { ConsolePasswordResetNotifier } from '../src/infra/password-reset/console-password-reset-notifier.service.js';
import { PASSWORD_RESET_REQUESTED_MESSAGE } from '../src/infra/password-reset/password-reset.controller.js';
import { FakeAccountsRepository } from './mock/fake-accounts.repository.js';

// Sem broker, o módulo escolhe o notificador de console. Defina antes do import.
process.env.QUEUE_PROVIDER = 'memory';

const validCommon = {
  name: 'Maria Silva',
  email: 'console@example.com',
  password: 'Senha@123',
  cpf: '123.456.789-09',
  type: 'COMMON',
};

describe('Password reset without a queue (e2e)', () => {
  let app: INestApplication;
  const accountsRepository = new FakeAccountsRepository();

  beforeAll(async () => {
    const { AccountsModule } = await import('../src/infra/accounts.module.js');

    const moduleRef = await Test.createTestingModule({ imports: [AccountsModule] })
      .overrideProvider(AccountRepository)
      .useValue(accountsRepository)
      .compile();

    app = moduleRef.createNestApplication();
    await app.init();
  });

  afterAll(async () => {
    await app.close();
    vi.restoreAllMocks();
  });

  it('uses the console notifier and does not register a queue publisher', () => {
    expect(app.get(PasswordResetNotifier)).toBeInstanceOf(ConsolePasswordResetNotifier);
    expect(() => app.get(EmailQueuePublisher, { strict: false })).toThrow();
  });

  it('writes the message to the log and returns 202', async () => {
    const log = vi.spyOn(Logger.prototype, 'log').mockImplementation(() => undefined);

    await request(app.getHttpServer()).post('/accounts').send(validCommon).expect(201);

    const res = await request(app.getHttpServer())
      .post('/auth/forgot-password')
      .send({ email: validCommon.email });

    expect(res.status).toBe(202);
    expect(res.body).toEqual({ message: PASSWORD_RESET_REQUESTED_MESSAGE });

    const logged = log.mock.calls.map((call) => String(call[0])).join('\n');
    expect(logged).toContain('não publicada, QUEUE_PROVIDER=memory');
    expect(logged).toContain('"email":"console@example.com"');
    expect(logged).toContain('http://localhost:3000/reset-password?token=');
  });
});
