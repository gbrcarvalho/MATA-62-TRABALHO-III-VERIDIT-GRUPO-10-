import { Logger } from '@nestjs/common';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { PasswordResetMessage } from '../../domain/password-reset.js';
import { ConsolePasswordResetNotifier } from './console-password-reset-notifier.service.js';
import { MailConfig } from './mail.config.js';

const config: MailConfig = {
  passwordResetUrl: 'http://localhost:3000/reset-password',
};

const message: PasswordResetMessage = {
  name: 'Maria Silva',
  to: 'maria@example.com',
  token: 'reset-token',
  expiresAt: new Date('2026-01-01T13:00:00.000Z'),
};

describe('ConsolePasswordResetNotifier', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('writes the message that would be published, without publishing it', async () => {
    const log = vi.spyOn(Logger.prototype, 'log').mockImplementation(() => undefined);

    await new ConsolePasswordResetNotifier(config).send(message);

    expect(log).toHaveBeenCalledTimes(1);
    const logged = String(log.mock.calls[0][0]);
    expect(logged).toContain('QUEUE_PROVIDER=memory');
    expect(logged).toContain('"email":"maria@example.com"');
    expect(logged).toContain('"name":"Maria Silva"');
    expect(logged).toContain('"subject":"Redefinição de senha — Veridit"');
    expect(logged).toContain('http://localhost:3000/reset-password?token=reset-token');
  });

  it('does not reject when the message is written', async () => {
    vi.spyOn(Logger.prototype, 'log').mockImplementation(() => undefined);

    await expect(new ConsolePasswordResetNotifier(config).send(message)).resolves.toBeUndefined();
  });
});
