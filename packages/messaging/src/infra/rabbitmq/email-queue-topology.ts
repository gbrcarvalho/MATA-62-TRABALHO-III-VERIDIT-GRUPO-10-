import type { Channel } from 'amqplib';
import type { EmailQueueConfig } from '../../config/email-queue.config.js';

/** Subconjunto do canal usado na declaração, para facilitar fakes em testes. */
export type TopologyChannel = Pick<Channel, 'assertExchange' | 'assertQueue' | 'bindQueue'>;

export const EMAIL_QUEUE_EXCHANGE_TYPE = 'topic';

/**
 * Declara a topologia da fila de e-mail (ADR-012) de forma idempotente:
 * exchange principal, fila principal apontando para a DLX, exchange de
 * dead-letter e DLQ. Publisher e consumer compartilham esta função para que
 * a topologia nunca diverga entre os serviços.
 *
 * A DLQ recebe mensagens rejeitadas sem requeue (ex.: payload inválido) ou
 * expiradas. O `nack` com requeue continua sendo decidido pelo consumer.
 */
export async function declareEmailQueueTopology(
  channel: TopologyChannel,
  config: EmailQueueConfig,
): Promise<void> {
  await channel.assertExchange(config.deadLetterExchange, EMAIL_QUEUE_EXCHANGE_TYPE, {
    durable: true,
  });
  await channel.assertQueue(config.deadLetterQueue, { durable: true });
  await channel.bindQueue(
    config.deadLetterQueue,
    config.deadLetterExchange,
    config.deadLetterRoutingKey,
  );

  await channel.assertExchange(config.exchange, EMAIL_QUEUE_EXCHANGE_TYPE, { durable: true });
  await channel.assertQueue(config.queue, {
    durable: true,
    arguments: {
      'x-dead-letter-exchange': config.deadLetterExchange,
      'x-dead-letter-routing-key': config.deadLetterRoutingKey,
    },
  });
  await channel.bindQueue(config.queue, config.exchange, config.routingKey);
}
