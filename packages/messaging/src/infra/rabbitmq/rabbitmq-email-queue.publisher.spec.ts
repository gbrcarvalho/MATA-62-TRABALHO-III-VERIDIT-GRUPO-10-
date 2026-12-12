import { EventEmitter } from 'node:events';
import { setTimeout as delay } from 'node:timers/promises';
import { vi } from 'vitest';
import type { Message } from '@veridit/contracts';
import { loadEmailQueueConfig } from '../../config/email-queue.config.js';
import {
  RabbitMqEmailQueuePublisher,
  type PublisherChannel,
  type PublisherConnection,
} from './rabbitmq-email-queue.publisher.js';

const config = loadEmailQueueConfig({
  QUEUE_PROVIDER: 'rabbitmq',
  RABBITMQ_URL: 'amqp://guest:guest@localhost:5672',
});

const message: Message = {
  name: 'João Silva',
  email: 'joao@example.com',
  subject: 'Compra confirmada',
  content: '<p>Seus créditos foram liberados.</p>',
};

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function createHarness() {
  const emitter = new EventEmitter();

  const assertExchange = vi.fn().mockResolvedValue({});
  const assertQueue = vi.fn().mockResolvedValue({});
  const bindQueue = vi.fn().mockResolvedValue({});
  const publish = vi.fn().mockReturnValue(true);
  const closeChannel = vi.fn().mockResolvedValue(undefined);
  const createChannel = vi.fn();
  const closeConnection = vi.fn().mockResolvedValue(undefined);
  const onConnection = vi.fn();
  const connect = vi.fn();

  const channel: PublisherChannel = {
    assertExchange,
    assertQueue,
    bindQueue,
    publish,
    close: closeChannel,
    once: (event, listener) => emitter.once(event, listener),
    removeListener: (event, listener) => emitter.removeListener(event, listener),
    on: (event, listener) => emitter.on(event, listener),
  };

  const connection: PublisherConnection = {
    createChannel,
    close: closeConnection,
    on: onConnection,
  };

  createChannel.mockResolvedValue(channel);
  connect.mockResolvedValue(connection);

  const logger = { warn: vi.fn(), error: vi.fn() };

  return {
    emitter,
    channel,
    connection,
    connect,
    logger,
    mocks: {
      assertExchange,
      assertQueue,
      bindQueue,
      publish,
      closeChannel,
      createChannel,
      closeConnection,
      onConnection,
    },
  };
}

function createPublisher(harness: ReturnType<typeof createHarness>) {
  return new RabbitMqEmailQueuePublisher(config, {
    connect: harness.connect,
    logger: harness.logger,
  });
}

describe('RabbitMqEmailQueuePublisher', () => {
  it('exige RABBITMQ_URL na construção', () => {
    expect(
      () => new RabbitMqEmailQueuePublisher(loadEmailQueueConfig({}), { logger: console }),
    ).toThrow('RABBITMQ_URL');
  });

  it('conecta sob demanda e declara a topologia antes de publicar', async () => {
    const harness = createHarness();
    const publisher = createPublisher(harness);

    expect(harness.connect).not.toHaveBeenCalled();

    await publisher.publish(message);

    expect(harness.connect).toHaveBeenCalledTimes(1);
    expect(harness.connect).toHaveBeenCalledWith('amqp://guest:guest@localhost:5672');
    expect(harness.mocks.createChannel).toHaveBeenCalledTimes(1);
    expect(harness.mocks.assertExchange).toHaveBeenCalled();
    expect(harness.mocks.assertQueue).toHaveBeenCalledTimes(2);
  });

  it('publica JSON persistente na exchange e routing key configuradas', async () => {
    const harness = createHarness();
    const publisher = createPublisher(harness);

    await publisher.publish(message);

    const [exchange, routingKey, body, options] = harness.mocks.publish.mock.calls[0];

    expect(exchange).toBe('veridit.notifications');
    expect(routingKey).toBe('email.requested');
    expect(JSON.parse((body as Buffer).toString('utf8'))).toEqual(message);
    expect(options).toMatchObject({ persistent: true, contentType: 'application/json' });
    expect(options.messageId).toMatch(UUID);
    expect(typeof options.timestamp).toBe('number');
  });

  it('gera um messageId diferente para cada mensagem', async () => {
    const harness = createHarness();
    const publisher = createPublisher(harness);

    await publisher.publish(message);
    await publisher.publish(message);

    const ids = harness.mocks.publish.mock.calls.map(([, , , options]) => options.messageId);

    expect(new Set(ids).size).toBe(2);
  });

  it('reutiliza a conexão entre publicações', async () => {
    const harness = createHarness();
    const publisher = createPublisher(harness);

    await publisher.publish(message);
    await publisher.publish(message);

    expect(harness.connect).toHaveBeenCalledTimes(1);
    expect(harness.mocks.createChannel).toHaveBeenCalledTimes(1);
    expect(harness.mocks.assertQueue).toHaveBeenCalledTimes(2);
  });

  it('não guarda falha de conexão e tenta de novo na próxima publicação', async () => {
    const harness = createHarness();
    harness.connect
      .mockRejectedValueOnce(new Error('ECONNREFUSED'))
      .mockResolvedValueOnce(harness.connection);
    const publisher = createPublisher(harness);

    await expect(publisher.publish(message)).rejects.toThrow('ECONNREFUSED');
    await expect(publisher.publish(message)).resolves.toBeUndefined();

    expect(harness.connect).toHaveBeenCalledTimes(2);
  });

  it('espera o drain quando o buffer do canal está cheio', async () => {
    const harness = createHarness();
    harness.mocks.publish.mockReturnValueOnce(false);
    const publisher = createPublisher(harness);

    let settled = false;
    const publishing = publisher.publish(message).then(() => {
      settled = true;
    });

    await delay(0);
    expect(settled).toBe(false);

    harness.emitter.emit('drain');
    await publishing;

    expect(settled).toBe(true);
  });

  it('rejeita quando o canal fecha antes do drain', async () => {
    const harness = createHarness();
    harness.mocks.publish.mockReturnValueOnce(false);
    const publisher = createPublisher(harness);

    const publishing = publisher.publish(message);
    await delay(0);
    harness.emitter.emit('close');

    await expect(publishing).rejects.toThrow('drain');
  });

  it('fecha canal e conexão e é seguro repetir', async () => {
    const harness = createHarness();
    const publisher = createPublisher(harness);

    await publisher.publish(message);
    await publisher.close();
    await publisher.close();

    expect(harness.mocks.closeChannel).toHaveBeenCalledTimes(1);
    expect(harness.mocks.closeConnection).toHaveBeenCalledTimes(1);
  });

  it('não conecta ao fechar sem publicação', async () => {
    const harness = createHarness();
    const publisher = createPublisher(harness);

    await publisher.close();

    expect(harness.connect).not.toHaveBeenCalled();
    expect(harness.mocks.closeConnection).not.toHaveBeenCalled();
  });
});
