import { vi } from 'vitest';
import {
  FilesystemEmailQueuePublisher,
  InMemoryEmailQueuePublisher,
  RabbitMqEmailQueuePublisher,
  loadEmailQueueConfig,
  type EmailQueueLogger,
} from '@veridit/messaging';
import { createEmailQueuePublisher } from './email-queue.provider.js';

function createLogger(): EmailQueueLogger {
  return { warn: vi.fn(), error: vi.fn() };
}

describe('createEmailQueuePublisher', () => {
  it('cria o publisher em memória quando o provider é memory', () => {
    const config = loadEmailQueueConfig({ QUEUE_PROVIDER: 'memory' });

    const publisher = createEmailQueuePublisher(config, createLogger());

    expect(publisher).toBeInstanceOf(InMemoryEmailQueuePublisher);
  });

  it('cria o publisher RabbitMQ quando o provider é rabbitmq', () => {
    const config = loadEmailQueueConfig({
      QUEUE_PROVIDER: 'rabbitmq',
      RABBITMQ_URL: 'amqp://localhost:5672',
    });

    const publisher = createEmailQueuePublisher(config, createLogger());

    expect(publisher).toBeInstanceOf(RabbitMqEmailQueuePublisher);
  });

  it('cria o publisher de filesystem quando o provider é filesystem', () => {
    const config = loadEmailQueueConfig({ QUEUE_PROVIDER: 'filesystem' });

    const publisher = createEmailQueuePublisher(config, createLogger());

    expect(publisher).toBeInstanceOf(FilesystemEmailQueuePublisher);
  });

  it('usa memory como padrão quando QUEUE_PROVIDER não está definido', () => {
    const config = loadEmailQueueConfig({});

    expect(createEmailQueuePublisher(config, createLogger())).toBeInstanceOf(
      InMemoryEmailQueuePublisher,
    );
  });
});
