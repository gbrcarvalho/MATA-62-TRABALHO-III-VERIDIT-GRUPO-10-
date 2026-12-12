import { connect, type ChannelModel, type ConsumeMessage } from 'amqplib';
import { loadEmailQueueConfig } from '@veridit/messaging';
import { RabbitMQConsumer } from './rabbitmq-message-consumer.js';
import type { NotificationsConfig } from '../config/notifications.config.js';
import type { Message } from '@veridit/contracts';

vi.mock('amqplib', () => ({ connect: vi.fn() }));

const connectMock = vi.mocked(connect);

const message: Message = {
  name: 'João Silva',
  email: 'joao@example.com',
  subject: 'Compra confirmada',
  content: '<p>Seus créditos foram liberados.</p>',
};

function buildConfig(overrides: Partial<NotificationsConfig> = {}): NotificationsConfig {
  return {
    queue: loadEmailQueueConfig({
      QUEUE_PROVIDER: 'rabbitmq',
      RABBITMQ_URL: 'amqp://guest:guest@localhost:5672',
    }),
    mail: {
      host: 'localhost',
      port: 1025,
      secure: false,
      fromEmail: 'no-reply@veridit.local',
      fromName: 'Veridit',
    },
    ...overrides,
  };
}

function buildChannel() {
  return {
    assertExchange: vi.fn().mockResolvedValue({}),
    assertQueue: vi.fn().mockResolvedValue({}),
    bindQueue: vi.fn().mockResolvedValue({}),
    prefetch: vi.fn().mockResolvedValue({}),
    consume: vi.fn().mockResolvedValue({ consumerTag: 'tag' }),
    ack: vi.fn(),
    nack: vi.fn(),
    close: vi.fn().mockResolvedValue(undefined),
  };
}

function buildConnection(channel: ReturnType<typeof buildChannel>) {
  return {
    createChannel: vi.fn().mockResolvedValue(channel),
    close: vi.fn().mockResolvedValue(undefined),
  };
}

function consumeMessage(content: Buffer): ConsumeMessage {
  return { content } as ConsumeMessage;
}

async function startConsumer(channel: ReturnType<typeof buildChannel>) {
  const connection = buildConnection(channel);
  connectMock.mockResolvedValue(connection as unknown as ChannelModel);

  const consumer = new RabbitMQConsumer(buildConfig());
  const handler = vi.fn().mockResolvedValue(undefined);
  await consumer.start(handler);

  const callback = channel.consume.mock.calls[0]?.[1] as (raw: ConsumeMessage | null) => void;

  return { consumer, handler, connection, callback };
}

describe('RabbitMQConsumer', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('conecta e declara a topologia com DLQ e prefetch', async () => {
    const channel = buildChannel();
    const connection = buildConnection(channel);
    connectMock.mockResolvedValue(connection as unknown as ChannelModel);

    const consumer = new RabbitMQConsumer(buildConfig());
    await consumer.start(vi.fn());

    expect(connectMock).toHaveBeenCalledWith('amqp://guest:guest@localhost:5672');
    expect(channel.assertExchange).toHaveBeenCalledWith('veridit.notifications.dlx', 'topic', {
      durable: true,
    });
    expect(channel.assertExchange).toHaveBeenCalledWith('veridit.notifications', 'topic', {
      durable: true,
    });
    expect(channel.assertQueue).toHaveBeenCalledWith('notifications.email.dlq', {
      durable: true,
    });
    expect(channel.assertQueue).toHaveBeenCalledWith('notifications.email', {
      durable: true,
      arguments: {
        'x-dead-letter-exchange': 'veridit.notifications.dlx',
        'x-dead-letter-routing-key': 'email.requested.dead',
      },
    });
    expect(channel.bindQueue).toHaveBeenCalledWith(
      'notifications.email.dlq',
      'veridit.notifications.dlx',
      'email.requested.dead',
    );
    expect(channel.bindQueue).toHaveBeenCalledWith(
      'notifications.email',
      'veridit.notifications',
      'email.requested',
    );
    expect(channel.prefetch).toHaveBeenCalledWith(1);
    expect(channel.consume).toHaveBeenCalledWith('notifications.email', expect.any(Function));
  });

  it('usa o prefetch configurado', async () => {
    const channel = buildChannel();
    const connection = buildConnection(channel);
    connectMock.mockResolvedValue(connection as unknown as ChannelModel);

    const consumer = new RabbitMQConsumer(
      buildConfig({
        queue: loadEmailQueueConfig({
          QUEUE_PROVIDER: 'rabbitmq',
          RABBITMQ_URL: 'amqp://guest:guest@localhost:5672',
          RABBITMQ_PREFETCH: '5',
        }),
      }),
    );
    await consumer.start(vi.fn());

    expect(channel.prefetch).toHaveBeenCalledWith(5);
  });

  it('faz ack e chama o handler com a mensagem válida', async () => {
    const channel = buildChannel();
    const { handler, callback } = await startConsumer(channel);
    const raw = consumeMessage(Buffer.from(JSON.stringify(message)));

    callback(raw);

    await vi.waitFor(() => expect(channel.ack).toHaveBeenCalledWith(raw));
    expect(handler).toHaveBeenCalledWith(message);
    expect(channel.nack).not.toHaveBeenCalled();
  });

  it('faz nack sem requeue quando o payload é inválido', async () => {
    const channel = buildChannel();
    const { handler, callback } = await startConsumer(channel);
    const raw = consumeMessage(Buffer.from('não é json'));

    callback(raw);

    await vi.waitFor(() => expect(channel.nack).toHaveBeenCalledWith(raw, false, false));
    expect(handler).not.toHaveBeenCalled();
    expect(channel.ack).not.toHaveBeenCalled();
  });

  it('faz nack sem requeue quando o handler falha', async () => {
    const channel = buildChannel();
    const connection = buildConnection(channel);
    connectMock.mockResolvedValue(connection as unknown as ChannelModel);

    const consumer = new RabbitMQConsumer(buildConfig());
    const handler = vi.fn().mockRejectedValue(new Error('SMTP fora do ar'));
    await consumer.start(handler);

    const callback = channel.consume.mock.calls[0]?.[1] as (raw: ConsumeMessage | null) => void;
    const raw = consumeMessage(Buffer.from(JSON.stringify(message)));

    callback(raw);

    await vi.waitFor(() => expect(channel.nack).toHaveBeenCalledWith(raw, false, false));
    expect(channel.ack).not.toHaveBeenCalled();
  });

  it('ignora o cancelamento do consumidor pelo broker', async () => {
    const channel = buildChannel();
    const { callback } = await startConsumer(channel);

    callback(null);

    await Promise.resolve();
    expect(channel.ack).not.toHaveBeenCalled();
    expect(channel.nack).not.toHaveBeenCalled();
  });

  it('fecha canal e conexão no stop', async () => {
    const channel = buildChannel();
    const { consumer, connection } = await startConsumer(channel);

    await consumer.stop();

    expect(channel.close).toHaveBeenCalled();
    expect(connection.close).toHaveBeenCalled();
  });

  it('não falha ao parar sem ter iniciado', async () => {
    const consumer = new RabbitMQConsumer(buildConfig());

    await expect(consumer.stop()).resolves.toBeUndefined();
  });

  it('falha no start sem RABBITMQ_URL', async () => {
    const consumer = new RabbitMQConsumer(
      buildConfig({
        queue: {
          ...loadEmailQueueConfig({
            QUEUE_PROVIDER: 'rabbitmq',
            RABBITMQ_URL: 'amqp://guest:guest@localhost:5672',
          }),
          rabbitmqUrl: undefined,
        },
      }),
    );

    await expect(consumer.start(vi.fn())).rejects.toThrow('RABBITMQ_URL é obrigatória');
  });
});
