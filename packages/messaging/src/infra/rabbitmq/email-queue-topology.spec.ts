import { vi } from 'vitest';
import { loadEmailQueueConfig } from '../../config/email-queue.config.js';
import { declareEmailQueueTopology, type TopologyChannel } from './email-queue-topology.js';

function createChannel() {
  return {
    assertExchange: vi.fn().mockResolvedValue({}),
    assertQueue: vi.fn().mockResolvedValue({}),
    bindQueue: vi.fn().mockResolvedValue({}),
  } satisfies TopologyChannel;
}

const config = loadEmailQueueConfig({});

describe('declareEmailQueueTopology', () => {
  it('declara DLX, DLQ e fila principal antes de ligar os bindings', async () => {
    const channel = createChannel();

    await declareEmailQueueTopology(channel, config);

    expect(channel.assertExchange.mock.calls).toEqual([
      ['veridit.notifications.dlx', 'topic', { durable: true }],
      ['veridit.notifications', 'topic', { durable: true }],
    ]);
    expect(channel.assertQueue.mock.calls).toEqual([
      ['notifications.email.dlq', { durable: true }],
      [
        'notifications.email',
        {
          durable: true,
          arguments: {
            'x-dead-letter-exchange': 'veridit.notifications.dlx',
            'x-dead-letter-routing-key': 'email.requested.dead',
          },
        },
      ],
    ]);
    expect(channel.bindQueue.mock.calls).toEqual([
      ['notifications.email.dlq', 'veridit.notifications.dlx', 'email.requested.dead'],
      ['notifications.email', 'veridit.notifications', 'email.requested'],
    ]);
  });

  it('aponta a fila principal para a DLX na criação', async () => {
    const channel = createChannel();

    await declareEmailQueueTopology(channel, config);

    const mainQueue = channel.assertQueue.mock.calls.find(
      ([queue]) => queue === 'notifications.email',
    );

    expect(mainQueue?.[1]).toMatchObject({
      durable: true,
      arguments: expect.objectContaining({
        'x-dead-letter-exchange': config.deadLetterExchange,
        'x-dead-letter-routing-key': config.deadLetterRoutingKey,
      }),
    });
  });

  it('deriva a topologia de nomes customizados', async () => {
    const channel = createChannel();
    const custom = loadEmailQueueConfig({
      RABBITMQ_EMAIL_EXCHANGE: 'test.exchange',
      RABBITMQ_EMAIL_QUEUE: 'test.queue',
      RABBITMQ_EMAIL_ROUTING_KEY: 'test.requested',
    });

    await declareEmailQueueTopology(channel, custom);

    expect(channel.assertExchange.mock.calls.map(([name]) => name)).toEqual([
      'test.exchange.dlx',
      'test.exchange',
    ]);
    expect(channel.assertQueue.mock.calls.map(([name]) => name)).toEqual([
      'test.queue.dlq',
      'test.queue',
    ]);
    expect(channel.bindQueue.mock.calls).toEqual([
      ['test.queue.dlq', 'test.exchange.dlx', 'test.requested.dead'],
      ['test.queue', 'test.exchange', 'test.requested'],
    ]);
  });

  it('propaga a falha do broker sem declarar o restante', async () => {
    const channel = createChannel();
    channel.assertExchange.mockRejectedValueOnce(new Error('PRECONDITION_FAILED'));

    await expect(declareEmailQueueTopology(channel, config)).rejects.toThrow('PRECONDITION_FAILED');
    expect(channel.assertQueue).not.toHaveBeenCalled();
  });
});
