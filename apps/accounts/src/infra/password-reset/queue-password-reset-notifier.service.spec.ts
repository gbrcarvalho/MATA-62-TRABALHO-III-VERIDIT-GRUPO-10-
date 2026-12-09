import { vi } from 'vitest';
import { parseMessage } from '@veridit/contracts';
import { EmailQueuePublisher, InMemoryEmailQueuePublisher } from '@veridit/messaging';
import { PasswordResetMessage } from '../../domain/password-reset.js';
import { QueuePasswordResetNotifier } from './queue-password-reset-notifier.service.js';
import { MailConfig } from './mail.config.js';

const config: MailConfig = {
  provider: 'console',
  passwordResetUrl: 'http://localhost:3000/reset-password',
};

const message: PasswordResetMessage = {
  name: 'Maria Silva',
  to: 'maria@example.com',
  token: 'reset-token',
  expiresAt: new Date('2026-01-01T13:00:00.000Z'),
};

function createPublisher() {
  const publisher = new InMemoryEmailQueuePublisher({ warn: vi.fn() });

  return { publisher, queue: new QueuePasswordResetNotifier(publisher, config) };
}

describe('QueuePasswordResetNotifier', () => {
  it('publica uma mensagem válida com nome, e-mail e link', async () => {
    const { publisher, queue } = createPublisher();

    await queue.send(message);

    expect(publisher.published).toHaveLength(1);
    expect(() => parseMessage(publisher.published[0])).not.toThrow();
    expect(publisher.published[0]).toMatchObject({
      name: 'Maria Silva',
      email: 'maria@example.com',
      subject: 'Redefinição de senha — Veridit',
    });
    expect(publisher.published[0].content).toContain(
      'http://localhost:3000/reset-password?token=reset-token',
    );
  });

  it('preserva a query string da URL base', async () => {
    const publisher = new InMemoryEmailQueuePublisher({ warn: vi.fn() });
    const queue = new QueuePasswordResetNotifier(publisher, {
      ...config,
      passwordResetUrl: 'http://localhost:3000/reset-password?lang=pt',
    });

    await queue.send(message);

    expect(publisher.published[0].content).toContain(
      'http://localhost:3000/reset-password?lang=pt&amp;token=reset-token',
    );
  });

  it('propaga a falha de publicação', async () => {
    const publish = vi.fn().mockRejectedValue(new Error('broker indisponível'));
    const publisher: EmailQueuePublisher = {
      publish,
      close: vi.fn().mockResolvedValue(undefined),
    };
    const queue = new QueuePasswordResetNotifier(publisher, config);

    await expect(queue.send(message)).rejects.toThrow('broker indisponível');
    expect(publish).toHaveBeenCalledTimes(1);
  });
});
