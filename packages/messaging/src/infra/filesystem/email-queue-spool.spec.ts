import { mkdtemp, readFile, readdir, rm, unlink } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { basename, join } from 'node:path';
import {
  claimNext,
  completeSpoolMessage,
  ensureSpool,
  failSpoolMessage,
  requeueProcessing,
  spoolPaths,
  writeSpoolMessage,
} from './email-queue-spool.js';

const message = {
  name: 'João Silva',
  email: 'joao@example.com',
  subject: 'Compra confirmada',
  content: '<p>Seus créditos foram liberados.</p>',
};

describe('email queue spool', () => {
  let root: string;
  let paths: ReturnType<typeof spoolPaths>;

  beforeEach(async () => {
    root = await mkdtemp(join(tmpdir(), 'veridit-spool-'));
    paths = spoolPaths(root);
  });

  afterEach(async () => {
    await rm(root, { recursive: true, force: true });
  });

  it('cria as quatro pastas do spool', async () => {
    await ensureSpool(root);

    await expect(readdir(paths.new)).resolves.toEqual([]);
    await expect(readdir(paths.processing)).resolves.toEqual([]);
    await expect(readdir(paths.done)).resolves.toEqual([]);
    await expect(readdir(paths.failed)).resolves.toEqual([]);
  });

  it('grava a mensagem em new/ sem deixar arquivo temporário', async () => {
    const path = await writeSpoolMessage(root, message);

    const files = await readdir(paths.new);
    expect(files).toEqual([basename(path)]);
    expect(files.some((file) => file.startsWith('.tmp-'))).toBe(false);
    expect(JSON.parse(await readFile(path, 'utf8'))).toEqual(message);
  });

  it('ordena as mensagens pela ordem de publicação', async () => {
    await writeSpoolMessage(root, { order: 1 });
    await writeSpoolMessage(root, { order: 2 });
    await writeSpoolMessage(root, { order: 3 });

    const received: unknown[] = [];
    let claimed = await claimNext(root);

    while (claimed) {
      received.push(JSON.parse(await readFile(claimed.path, 'utf8')));
      claimed = await claimNext(root);
    }

    expect(received).toEqual([{ order: 1 }, { order: 2 }, { order: 3 }]);
  });

  it('claimNext move o arquivo para processing/ e devolve null quando vazio', async () => {
    const path = await writeSpoolMessage(root, message);
    const claimed = await claimNext(root);

    expect(claimed).toEqual({
      filename: basename(path),
      path: join(paths.processing, basename(path)),
    });
    await expect(readdir(paths.new)).resolves.toEqual([]);
    await expect(readdir(paths.processing)).resolves.toEqual([basename(path)]);
    await expect(claimNext(root)).resolves.toBeNull();
  });

  it('ignora a mensagem removida antes do claim', async () => {
    const path = await writeSpoolMessage(root, message);
    await unlink(path);

    await expect(claimNext(root)).resolves.toBeNull();
  });

  it('move a mensagem reivindicada para done/', async () => {
    const path = await writeSpoolMessage(root, message);
    const claimed = await claimNext(root);

    await completeSpoolMessage(root, claimed!.filename);

    await expect(readdir(paths.processing)).resolves.toEqual([]);
    await expect(readdir(paths.done)).resolves.toEqual([basename(path)]);
  });

  it('move a mensagem reivindicada para failed/', async () => {
    const path = await writeSpoolMessage(root, message);
    const claimed = await claimNext(root);

    await failSpoolMessage(root, claimed!.filename);

    await expect(readdir(paths.processing)).resolves.toEqual([]);
    await expect(readdir(paths.failed)).resolves.toEqual([basename(path)]);
  });

  it('devolve processing/ para new/ e preserva a ordem', async () => {
    await writeSpoolMessage(root, { order: 1 });
    await writeSpoolMessage(root, { order: 2 });
    await claimNext(root);
    await claimNext(root);

    await expect(requeueProcessing(root)).resolves.toBe(2);

    await expect(readdir(paths.processing)).resolves.toEqual([]);
    const filenames = await readdir(paths.new);
    expect(filenames).toHaveLength(2);

    const first = await claimNext(root);
    expect(JSON.parse(await readFile(first!.path, 'utf8'))).toEqual({ order: 1 });
  });

  it('requeueProcessing é idempotente quando processing/ está vazio', async () => {
    await ensureSpool(root);

    await expect(requeueProcessing(root)).resolves.toBe(0);
  });
});
