import {
  FilesystemEmailQueuePublisher,
  InMemoryEmailQueuePublisher,
  RabbitMqEmailQueuePublisher,
  type EmailQueueConfig,
  type EmailQueueLogger,
  type EmailQueuePublisher,
} from '@veridit/messaging';

export function createEmailQueuePublisher(
  config: EmailQueueConfig,
  logger: EmailQueueLogger,
): EmailQueuePublisher {
  if (config.provider === 'rabbitmq') {
    return new RabbitMqEmailQueuePublisher(config, { logger });
  }

  if (config.provider === 'filesystem') {
    return new FilesystemEmailQueuePublisher(config);
  }

  return new InMemoryEmailQueuePublisher(logger);
}
