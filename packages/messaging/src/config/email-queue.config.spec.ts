import { resolve } from 'node:path';
import {
  DEFAULT_SPOOL_DIRECTORY,
  EMAIL_QUEUE_DEFAULTS,
  loadEmailQueueConfig,
} from './email-queue.config.js';

describe('loadEmailQueueConfig', () => {
  it('usa memory e os defaults quando o ambiente está vazio', () => {
    const config = loadEmailQueueConfig({});

    expect(config).toEqual({
      provider: 'memory',
      rabbitmqUrl: undefined,
      exchange: 'veridit.notifications',
      queue: 'notifications.email',
      routingKey: 'email.requested',
      prefetch: 1,
      deadLetterExchange: 'veridit.notifications.dlx',
      deadLetterQueue: 'notifications.email.dlq',
      deadLetterRoutingKey: 'email.requested.dead',
      spoolDirectory: DEFAULT_SPOOL_DIRECTORY,
      pollIntervalMs: EMAIL_QUEUE_DEFAULTS.pollIntervalMs,
    });
  });

  it('aceita rabbitmq com URL', () => {
    const config = loadEmailQueueConfig({
      QUEUE_PROVIDER: 'rabbitmq',
      RABBITMQ_URL: 'amqp://guest:guest@localhost:5672',
    });

    expect(config.provider).toBe('rabbitmq');
    expect(config.rabbitmqUrl).toBe('amqp://guest:guest@localhost:5672');
  });

  it('normaliza o provider em maiúsculas e com espaços', () => {
    const config = loadEmailQueueConfig({
      QUEUE_PROVIDER: ' RABBITMQ ',
      RABBITMQ_URL: 'amqps://user:pass@host/vhost',
    });

    expect(config.provider).toBe('rabbitmq');
  });

  it('exige RABBITMQ_URL quando o provider é rabbitmq', () => {
    expect(() => loadEmailQueueConfig({ QUEUE_PROVIDER: 'rabbitmq' })).toThrow('RABBITMQ_URL');
  });

  it('rejeita provider desconhecido', () => {
    expect(() => loadEmailQueueConfig({ QUEUE_PROVIDER: 'sqs' })).toThrow('QUEUE_PROVIDER');
  });

  it('proíbe memory em produção', () => {
    expect(() => loadEmailQueueConfig({ NODE_ENV: 'production' })).toThrow('produção');
    expect(() =>
      loadEmailQueueConfig({ NODE_ENV: 'production', QUEUE_PROVIDER: 'memory' }),
    ).toThrow('produção');
  });

  it('aceita rabbitmq em produção', () => {
    const config = loadEmailQueueConfig({
      NODE_ENV: 'production',
      QUEUE_PROVIDER: 'rabbitmq',
      RABBITMQ_URL: 'amqps://user:pass@host/vhost',
    });

    expect(config.provider).toBe('rabbitmq');
  });

  it('respeita nomes customizados e deriva a DLQ', () => {
    const config = loadEmailQueueConfig({
      RABBITMQ_EMAIL_EXCHANGE: 'test.exchange',
      RABBITMQ_EMAIL_QUEUE: 'test.queue',
      RABBITMQ_EMAIL_ROUTING_KEY: 'test.requested',
    });

    expect(config.deadLetterExchange).toBe('test.exchange.dlx');
    expect(config.deadLetterQueue).toBe('test.queue.dlq');
    expect(config.deadLetterRoutingKey).toBe('test.requested.dead');
  });

  it('ignora valores vazios e volta ao default', () => {
    const config = loadEmailQueueConfig({
      RABBITMQ_EMAIL_EXCHANGE: '   ',
      RABBITMQ_EMAIL_QUEUE: '',
    });

    expect(config.exchange).toBe(EMAIL_QUEUE_DEFAULTS.exchange);
    expect(config.queue).toBe(EMAIL_QUEUE_DEFAULTS.queue);
  });

  it('aceita prefetch positivo', () => {
    expect(loadEmailQueueConfig({ RABBITMQ_PREFETCH: '5' }).prefetch).toBe(5);
  });

  it.each(['0', '-1', 'abc', '1.5'])('rejeita RABBITMQ_PREFETCH=%s', (value) => {
    expect(() => loadEmailQueueConfig({ RABBITMQ_PREFETCH: value })).toThrow('RABBITMQ_PREFETCH');
  });

  it('aceita filesystem e usa o diretório padrão', () => {
    const config = loadEmailQueueConfig({ QUEUE_PROVIDER: ' FILESYSTEM ' });

    expect(config.provider).toBe('filesystem');
    expect(config.spoolDirectory).toBe(DEFAULT_SPOOL_DIRECTORY);
    expect(config.pollIntervalMs).toBe(EMAIL_QUEUE_DEFAULTS.pollIntervalMs);
  });

  it('resolve QUEUE_DIRECTORY configurado', () => {
    const config = loadEmailQueueConfig({
      QUEUE_PROVIDER: 'filesystem',
      QUEUE_DIRECTORY: 'relative-spool',
    });

    expect(config.spoolDirectory).toBe(resolve('relative-spool'));
  });

  it('volta ao spool padrão quando QUEUE_DIRECTORY está vazio', () => {
    const config = loadEmailQueueConfig({ QUEUE_DIRECTORY: '   ' });

    expect(config.spoolDirectory).toBe(DEFAULT_SPOOL_DIRECTORY);
  });

  it('aceita QUEUE_POLL_INTERVAL_MS positivo', () => {
    expect(loadEmailQueueConfig({ QUEUE_POLL_INTERVAL_MS: '250' }).pollIntervalMs).toBe(250);
  });

  it.each(['0', '-1', 'abc', '1.5'])('rejeita QUEUE_POLL_INTERVAL_MS=%s', (value) => {
    expect(() => loadEmailQueueConfig({ QUEUE_POLL_INTERVAL_MS: value })).toThrow(
      'QUEUE_POLL_INTERVAL_MS',
    );
  });

  it('proíbe filesystem em produção', () => {
    expect(() =>
      loadEmailQueueConfig({ NODE_ENV: 'production', QUEUE_PROVIDER: 'filesystem' }),
    ).toThrow('QUEUE_PROVIDER=filesystem não é permitido em produção');
  });
});
