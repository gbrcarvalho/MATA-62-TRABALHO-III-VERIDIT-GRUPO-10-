import { mkdtemp, readdir, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import type { Message } from '@veridit/contracts';
import { FilesystemEmailQueuePublisher, spoolPaths } from '@veridit/messaging';
import { FilesystemMessageConsumer } from '../src/infra/consumers/filesystem-message-consumer.js';
import {
  loadNotificationsConfig,
  type NotificationsConfig,
} from '../src/infra/config/notifications.config.js';

const message: Message = {
  name: 'João Silva',
  email: 'joao@example.com',
  subject: 'Compra confirmada',
  content: '<p>Seus créditos foram liberados.</p>',
};

describe('Filesystem queue integration', () => {
  let root: string;
  let config: NotificationsConfig;
  let consumer: FilesystemMessageConsumer | null;

  beforeEach(async () => {
    root = await mkdtemp(join(tmpdir(), 'veridit-fs-integration-'));
    consumer = null;
    config = loadNotificationsConfig({
      NODE_ENV: 'test',
      QUEUE_PROVIDER: 'filesystem',
      QUEUE_DIRECTORY: root,
      QUEUE_POLL_INTERVAL_MS: '5',
    });
  });

  afterEach(async () => {
    await consumer?.stop();
    await rm(root, { recursive: true, force: true });
  });

  async function waitForDone(count: number): Promise<void> {
    const deadline = Date.now() + 3000;

    while (Date.now() < deadline) {
      if ((await readdir(spoolPaths(root).done)).length >= count) return;
      await delay(10);
    }

    throw new Error(`esperava ${count} mensagem(ns) em done/`);
  }

  it('publica, consome e move a mensagem para done/', async () => {
    const received: Message[] = [];
    const publisher = new FilesystemEmailQueuePublisher(config.queue);
    const instance = new FilesystemMessageConsumer(config);
    consumer = instance;

    await instance.start(async (receivedMessage) => {
      received.push(receivedMessage);
    });
    await publisher.publish(message);
    await waitForDone(1);

    expect(received).toEqual([message]);
    await expect(readdir(spoolPaths(root).new)).resolves.toEqual([]);
    await expect(readdir(spoolPaths(root).processing)).resolves.toEqual([]);
    await expect(readdir(spoolPaths(root).done)).resolves.toHaveLength(1);

    await publisher.close();
  });

  it('entrega mensagens publicadas com o consumer parado, em ordem', async () => {
    const publisher = new FilesystemEmailQueuePublisher(config.queue);
    await publisher.publish(message);
    await publisher.publish({ ...message, subject: 'Segunda mensagem' });

    await expect(readdir(spoolPaths(root).done)).resolves.toEqual([]);

    const received: Message[] = [];
    const instance = new FilesystemMessageConsumer(config);
    consumer = instance;
    await instance.start(async (receivedMessage) => {
      received.push(receivedMessage);
    });
    await waitForDone(2);

    expect(received.map((receivedMessage) => receivedMessage.subject)).toEqual([
      message.subject,
      'Segunda mensagem',
    ]);
  });
});
