import { mkdtemp, readdir, rename, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { basename, join } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import type { Message } from '@veridit/contracts';
import { ensureSpool, spoolPaths, writeSpoolMessage } from '@veridit/messaging';
import { FilesystemMessageConsumer } from './filesystem-message-consumer.js';
import type { NotificationsConfig } from '../config/notifications.config.js';
import { loadNotificationsConfig } from '../config/notifications.config.js';

const message: Message = {
  name: 'João Silva',
  email: 'joao@example.com',
  subject: 'Compra confirmada',
  content: '<p>Seus créditos foram liberados.</p>',
};

function buildConfig(root: string, pollIntervalMs = 5): NotificationsConfig {
  return loadNotificationsConfig({
    NODE_ENV: 'test',
    QUEUE_PROVIDER: 'filesystem',
    QUEUE_DIRECTORY: root,
    QUEUE_POLL_INTERVAL_MS: String(pollIntervalMs),
  });
}

async function waitFor(condition: () => Promise<boolean>, timeoutMs = 3000): Promise<void> {
  const deadline = Date.now() + timeoutMs;

  while (Date.now() < deadline) {
    if (await condition()) return;
    await delay(10);
  }

  throw new Error('condição não satisfeita no prazo');
}

describe('FilesystemMessageConsumer', () => {
  let root: string;
  let consumer: FilesystemMessageConsumer | null;

  beforeEach(async () => {
    root = await mkdtemp(join(tmpdir(), 'veridit-consumer-'));
    consumer = null;
  });

  afterEach(async () => {
    await consumer?.stop();
    await rm(root, { recursive: true, force: true });
  });

  function build() {
    consumer = new FilesystemMessageConsumer(buildConfig(root));
    return consumer;
  }

  it('processa a mensagem e move para done/', async () => {
    const handler = vi.fn().mockResolvedValue(undefined);
    const path = await writeSpoolMessage(root, message);

    await build().start(handler);

    await waitFor(async () => (await readdir(spoolPaths(root).done)).length === 1);

    expect(handler).toHaveBeenCalledTimes(1);
    expect(handler).toHaveBeenCalledWith(message);
    await expect(readdir(spoolPaths(root).new)).resolves.toEqual([]);
    await expect(readdir(spoolPaths(root).processing)).resolves.toEqual([]);
    await expect(readdir(spoolPaths(root).done)).resolves.toEqual([basename(path)]);
  });

  it('move payload inválido para failed/ sem chamar o handler', async () => {
    const handler = vi.fn().mockResolvedValue(undefined);
    await ensureSpool(root);
    await writeFile(join(spoolPaths(root).new, 'broken.json'), 'não é json');

    await build().start(handler);

    await waitFor(async () => (await readdir(spoolPaths(root).failed)).length === 1);

    expect(handler).not.toHaveBeenCalled();
    await expect(readdir(spoolPaths(root).processing)).resolves.toEqual([]);
    await expect(readdir(spoolPaths(root).failed)).resolves.toEqual(['broken.json']);
  });

  it('move para failed/ quando o handler falha', async () => {
    const handler = vi.fn().mockRejectedValue(new Error('SMTP fora do ar'));
    await writeSpoolMessage(root, message);

    await build().start(handler);

    await waitFor(async () => (await readdir(spoolPaths(root).failed)).length === 1);

    expect(handler).toHaveBeenCalledTimes(1);
    await expect(readdir(spoolPaths(root).done)).resolves.toEqual([]);
  });

  it('devolve processing/ para new/ no start', async () => {
    const paths = spoolPaths(root);
    await writeSpoolMessage(root, message);
    const [filename] = await readdir(paths.new);
    await rename(join(paths.new, filename!), join(paths.processing, filename!));

    const handler = vi.fn().mockResolvedValue(undefined);
    await build().start(handler);

    await waitFor(async () => (await readdir(paths.done)).length === 1);

    expect(handler).toHaveBeenCalledWith(message);
    await expect(readdir(paths.processing)).resolves.toEqual([]);
  });

  it('stop encerra o polling e deixa mensagens novas em new/', async () => {
    const handler = vi.fn().mockResolvedValue(undefined);
    const instance = build();

    await instance.start(handler);
    await instance.stop();
    await writeSpoolMessage(root, message);
    await delay(50);

    expect(handler).not.toHaveBeenCalled();
    await expect(readdir(spoolPaths(root).new)).resolves.toHaveLength(1);
  });

  it('ignora arquivos temporários em new/', async () => {
    const handler = vi.fn().mockResolvedValue(undefined);
    await ensureSpool(root);
    await writeFile(join(spoolPaths(root).new, '.tmp-parcial.json'), '{"incomplete":');

    await build().start(handler);
    await delay(50);

    expect(handler).not.toHaveBeenCalled();
    await expect(readdir(spoolPaths(root).new)).resolves.toEqual(['.tmp-parcial.json']);
  });

  it('não sobrepõe ticks quando o handler é lento', async () => {
    let active = 0;
    let maxActive = 0;

    const handler = vi.fn(async () => {
      active += 1;
      maxActive = Math.max(maxActive, active);
      await delay(30);
      active -= 1;
    });

    const instance = build();
    await instance.start(handler);

    await Promise.all([
      writeSpoolMessage(root, message),
      writeSpoolMessage(root, { ...message, subject: 'Segunda' }),
      writeSpoolMessage(root, { ...message, subject: 'Terceira' }),
    ]);

    await waitFor(async () => (await readdir(spoolPaths(root).done)).length === 3, 5000);

    expect(maxActive).toBe(1);
    expect(handler).toHaveBeenCalledTimes(3);
  });
});
