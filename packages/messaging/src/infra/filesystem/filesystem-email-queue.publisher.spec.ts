import { mkdtemp, readFile, readdir, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { Message } from '@veridit/contracts';
import { FilesystemEmailQueuePublisher } from './filesystem-email-queue.publisher.js';

const message: Message = {
  name: 'João Silva',
  email: 'joao@example.com',
  subject: 'Compra confirmada',
  content: '<p>Seus créditos foram liberados.</p>',
};

describe('FilesystemEmailQueuePublisher', () => {
  let root: string;

  beforeEach(async () => {
    root = await mkdtemp(join(tmpdir(), 'veridit-publisher-'));
  });

  afterEach(async () => {
    await rm(root, { recursive: true, force: true });
  });

  function buildPublisher(directory = join(root, 'queue')) {
    return new FilesystemEmailQueuePublisher({ spoolDirectory: directory });
  }

  it('cria o spool e grava a mensagem em new/', async () => {
    const publisher = buildPublisher();

    await publisher.publish(message);

    const directory = join(root, 'queue', 'new');
    const files = await readdir(directory);

    expect(files).toHaveLength(1);
    expect(JSON.parse(await readFile(join(directory, files[0]!), 'utf8'))).toEqual(message);
    await expect(readdir(join(root, 'queue', 'processing'))).resolves.toEqual([]);
    await expect(readdir(join(root, 'queue', 'done'))).resolves.toEqual([]);
    await expect(readdir(join(root, 'queue', 'failed'))).resolves.toEqual([]);
  });

  it('usa nomes únicos para mensagens iguais', async () => {
    const publisher = buildPublisher();

    await publisher.publish(message);
    await publisher.publish(message);

    const files = await readdir(join(root, 'queue', 'new'));

    expect(files).toHaveLength(2);
    expect(new Set(files).size).toBe(2);
  });

  it('close é idempotente e não impede novas publicações', async () => {
    const publisher = buildPublisher();

    await publisher.close();
    await publisher.close();
    await publisher.publish(message);

    await expect(readdir(join(root, 'queue', 'new'))).resolves.toHaveLength(1);
  });
});
