import { randomUUID } from 'node:crypto';
import { connect, type Channel, type ChannelModel } from 'amqplib';
import { buildPurchaseConfirmationMessage, type Message } from '@veridit/contracts';
import {
  loadEmailQueueConfig,
  RabbitMqEmailQueuePublisher,
  type EmailQueueConfig,
} from '@veridit/messaging';
import { RabbitMQConsumer } from '../src/infra/consumers/rabbitmq-message-consumer.js';
import type { NotificationsConfig } from '../src/infra/config/notifications.config.js';

const RABBITMQ_URL = process.env.RABBITMQ_URL?.trim();
const SUFFIX = `${Date.now()}-${randomUUID().slice(0, 8)}`;

/**
 * Teste opt-in: só roda quando RABBITMQ_URL está definida.
 *
 *   RABBITMQ_URL=amqps://... pnpm --filter notifications test:integration
 *
 * Usa nomes únicos por execução para não colidir com a topologia real e apaga
 * tudo no final.
 */
describe.skipIf(!RABBITMQ_URL)('RabbitMQ integration', () => {
  const received: Message[] = [];

  let config: EmailQueueConfig;
  let consumer: RabbitMQConsumer;
  let publisher: RabbitMqEmailQueuePublisher;
  let connection: ChannelModel;
  let channel: Channel;

  beforeAll(async () => {
    config = loadEmailQueueConfig({
      ...process.env,
      QUEUE_PROVIDER: 'rabbitmq',
      RABBITMQ_URL,
      RABBITMQ_EMAIL_EXCHANGE: `veridit.test.${SUFFIX}`,
      RABBITMQ_EMAIL_QUEUE: `notifications.test.${SUFFIX}`,
      RABBITMQ_EMAIL_ROUTING_KEY: `email.test.${SUFFIX}`,
    });

    const url = config.rabbitmqUrl;
    if (!url) throw new Error('RABBITMQ_URL ausente no teste de integração');

    connection = await connect(url);
    channel = await connection.createChannel();

    consumer = new RabbitMQConsumer(buildNotificationsConfig(config));
    await consumer.start(async (message) => {
      received.push(message);
    });

    publisher = new RabbitMqEmailQueuePublisher(config);
  });

  afterAll(async () => {
    await consumer?.stop();
    await publisher?.close();

    if (channel && config) {
      await deleteQueue(channel, config.deadLetterQueue);
      await deleteQueue(channel, config.queue);
      await deleteExchange(channel, config.deadLetterExchange);
      await deleteExchange(channel, config.exchange);
      await channel.close();
    }

    await connection?.close();
  });

  it('publica, consome, faz ack e esvazia a fila', async () => {
    const message = buildPurchaseConfirmationMessage({
      name: 'João Silva',
      email: 'joao@example.com',
      packageName: 'Essencial',
      creditAmount: 100,
      purchaseId: `integration-${SUFFIX}`,
    });

    await publisher.publish(message);

    await vi.waitFor(() => expect(received).toHaveLength(1), { timeout: 15000 });
    expect(received[0]).toEqual(message);

    await vi.waitFor(
      async () => {
        const queue = await channel.checkQueue(config.queue);
        expect(queue.messageCount).toBe(0);
      },
      { timeout: 15000 },
    );
  }, 20000);

  it('move o payload inválido para a DLQ', async () => {
    const invalid = { subject: 'Payload inválido', generatedAt: new Date().toISOString() };

    await publisher.publish(invalid as unknown as Message);

    await vi.waitFor(
      async () => {
        const dlq = await channel.checkQueue(config.deadLetterQueue);
        expect(dlq.messageCount).toBe(1);
      },
      { timeout: 15000 },
    );

    expect(received).toHaveLength(1);
  }, 20000);
});

function buildNotificationsConfig(queue: EmailQueueConfig): NotificationsConfig {
  return {
    queue,
    mail: {
      host: 'localhost',
      port: 1025,
      secure: false,
      fromEmail: 'no-reply@veridit.local',
      fromName: 'Veridit',
    },
  };
}

async function deleteQueue(channel: Channel, queue: string): Promise<void> {
  try {
    await channel.deleteQueue(queue);
  } catch {
    // Fila já ausente: a limpeza é best-effort.
  }
}

async function deleteExchange(channel: Channel, exchange: string): Promise<void> {
  try {
    await channel.deleteExchange(exchange);
  } catch {
    // Exchange já ausente: a limpeza é best-effort.
  }
}
