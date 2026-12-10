import { resolve } from 'node:path';
import { loadNotificationsConfig, NotificationsConfig } from './notifications.config.js';

function env(overrides: NodeJS.ProcessEnv = {}): NodeJS.ProcessEnv {
  return { NODE_ENV: 'test', ...overrides };
}

describe('loadNotificationsConfig', () => {
  it('usa os valores padrão', () => {
    const config = loadNotificationsConfig(env());

    expect(config.queue.provider).toBe('memory');
    expect(config.queue.rabbitmqUrl).toBeUndefined();
    expect(config.queue.exchange).toBe('veridit.notifications');
    expect(config.queue.queue).toBe('notifications.email');
    expect(config.queue.routingKey).toBe('email.requested');
    expect(config.queue.prefetch).toBe(1);
    expect(config.queue.deadLetterExchange).toBe('veridit.notifications.dlx');
    expect(config.queue.deadLetterQueue).toBe('notifications.email.dlq');
    expect(config.queue.deadLetterRoutingKey).toBe('email.requested.dead');
    expect(config.mail).toEqual({
      host: 'localhost',
      port: 1025,
      secure: false,
      user: undefined,
      pass: undefined,
      fromEmail: 'no-reply@veridit.local',
      fromName: 'Veridit',
    });
  });

  it('lê as variáveis informadas', () => {
    const config = loadNotificationsConfig(
      env({
        QUEUE_PROVIDER: 'rabbitmq',
        RABBITMQ_URL: 'amqp://localhost:5672',
        RABBITMQ_EMAIL_EXCHANGE: 'exchange',
        RABBITMQ_EMAIL_QUEUE: 'queue',
        RABBITMQ_EMAIL_ROUTING_KEY: 'routing',
        RABBITMQ_PREFETCH: '3',
        SMTP_HOST: 'smtp.example.com',
        SMTP_PORT: '587',
        SMTP_SECURE: 'true',
        SMTP_USER: 'user',
        SMTP_PASS: 'pass',
        MAIL_FROM_EMAIL: 'no-reply@example.com',
        MAIL_FROM_NAME: 'Example',
      }),
    );

    expect(config.queue).toMatchObject({
      provider: 'rabbitmq',
      rabbitmqUrl: 'amqp://localhost:5672',
      exchange: 'exchange',
      queue: 'queue',
      routingKey: 'routing',
      prefetch: 3,
    });
    expect(config.mail).toMatchObject({
      host: 'smtp.example.com',
      port: 587,
      secure: true,
      user: 'user',
      pass: 'pass',
      fromEmail: 'no-reply@example.com',
      fromName: 'Example',
    });
  });

  it('rejeita QUEUE_PROVIDER inválido', () => {
    expect(() => loadNotificationsConfig(env({ QUEUE_PROVIDER: 'sqs' }))).toThrow(
      'QUEUE_PROVIDER inválido',
    );
  });

  it('rejeita memory em produção', () => {
    expect(() =>
      loadNotificationsConfig(env({ NODE_ENV: 'production', SMTP_USER: 'u', SMTP_PASS: 'p' })),
    ).toThrow('QUEUE_PROVIDER=memory não é permitido em produção');
  });

  it('exige RABBITMQ_URL quando o provedor é rabbitmq', () => {
    expect(() => loadNotificationsConfig(env({ QUEUE_PROVIDER: 'rabbitmq' }))).toThrow(
      'RABBITMQ_URL é obrigatória',
    );
  });

  it('aceita filesystem com spool e intervalo próprios', () => {
    const config = loadNotificationsConfig(
      env({
        QUEUE_PROVIDER: 'filesystem',
        QUEUE_DIRECTORY: 'spool',
        QUEUE_POLL_INTERVAL_MS: '250',
      }),
    );

    expect(config.queue.provider).toBe('filesystem');
    expect(config.queue.spoolDirectory).toBe(resolve('spool'));
    expect(config.queue.pollIntervalMs).toBe(250);
  });

  it('exige SMTP_USER e SMTP_PASS em produção', () => {
    expect(() =>
      loadNotificationsConfig(
        env({
          NODE_ENV: 'production',
          QUEUE_PROVIDER: 'rabbitmq',
          RABBITMQ_URL: 'amqp://localhost',
        }),
      ),
    ).toThrow('SMTP_USER e SMTP_PASS são obrigatórios em produção');
  });

  it('aceita produção com RabbitMQ e credenciais SMTP', () => {
    const config: NotificationsConfig = loadNotificationsConfig(
      env({
        NODE_ENV: 'production',
        QUEUE_PROVIDER: 'rabbitmq',
        RABBITMQ_URL: 'amqp://localhost',
        SMTP_USER: 'user',
        SMTP_PASS: 'pass',
      }),
    );

    expect(config.queue.provider).toBe('rabbitmq');
    expect(config.mail.user).toBe('user');
  });

  it.each(['0', '-1', '70000', 'abc'])('rejeita SMTP_PORT inválida: %s', (port) => {
    expect(() => loadNotificationsConfig(env({ SMTP_PORT: port }))).toThrow('SMTP_PORT inválida');
  });
});
