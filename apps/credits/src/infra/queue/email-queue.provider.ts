import {
  FilesystemEmailQueuePublisher,
  InMemoryEmailQueuePublisher,
  RabbitMqEmailQueuePublisher,
  type EmailQueueConfig,
  type EmailQueueLogger,
  type EmailQueuePublisher,
} from '@veridit/messaging';

/**
 * Cria o publisher de e-mail conforme o provider configurado. `memory` é usado
 * em desenvolvimento/testes e não entrega; `rabbitmq` publica no broker real;
 * `filesystem` grava no spool local (demo sem broker).
 */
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
