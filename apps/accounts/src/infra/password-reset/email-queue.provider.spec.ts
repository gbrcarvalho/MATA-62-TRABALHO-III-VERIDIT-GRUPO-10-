import {
  FilesystemEmailQueuePublisher,
  InMemoryEmailQueuePublisher,
  RabbitMqEmailQueuePublisher,
  loadEmailQueueConfig,
} from '@veridit/messaging';
import { createEmailQueuePublisher } from './email-queue.provider.js';

describe('createEmailQueuePublisher', () => {
  it('cria o publisher em memória quando o provider é memory', () => {
    const config = loadEmailQueueConfig({ QUEUE_PROVIDER: 'memory' });

    expect(createEmailQueuePublisher(config)).toBeInstanceOf(InMemoryEmailQueuePublisher);
  });

  it('cria o publisher RabbitMQ quando o provider é rabbitmq', () => {
    const config = loadEmailQueueConfig({
      QUEUE_PROVIDER: 'rabbitmq',
      RABBITMQ_URL: 'amqp://localhost:5672',
    });

    expect(createEmailQueuePublisher(config)).toBeInstanceOf(RabbitMqEmailQueuePublisher);
  });

  it('cria o publisher de filesystem quando o provider é filesystem', () => {
    const config = loadEmailQueueConfig({ QUEUE_PROVIDER: 'filesystem' });

    expect(createEmailQueuePublisher(config)).toBeInstanceOf(FilesystemEmailQueuePublisher);
  });

  it('usa memory como padrão quando QUEUE_PROVIDER não está definido', () => {
    const config = loadEmailQueueConfig({});

    expect(createEmailQueuePublisher(config)).toBeInstanceOf(InMemoryEmailQueuePublisher);
  });
});
