import { mkdtemp, rm, utimes } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { FileLock } from './file-lock.js';

describe('FileLock', () => {
  let directory: string;
  let path: string;

  beforeEach(async () => {
    directory = await mkdtemp(join(tmpdir(), 'capture-lock-'));
    path = join(directory, 'captures.lock');
  });

  afterEach(async () => {
    await rm(directory, { recursive: true, force: true });
  });

  it('impede uma segunda aquisição enquanto a primeira está ativa', async () => {
    const lock = new FileLock(path, 60_000);

    const release = await lock.tryAcquire();
    expect(release).not.toBeNull();
    expect(await new FileLock(path, 60_000).tryAcquire()).toBeNull();

    await release!();
  });

  it('libera o lock para a próxima instância depois de liberado', async () => {
    const release = await new FileLock(path, 60_000).tryAcquire();
    await release!();

    expect(await new FileLock(path, 60_000).tryAcquire()).not.toBeNull();
  });

  it('assume um lock abandonado além do tempo limite', async () => {
    const abandoned = await new FileLock(path, 60_000).tryAcquire();
    expect(abandoned).not.toBeNull();

    const old = new Date(Date.now() - 10 * 60_000);
    await utimes(path, old, old);

    expect(await new FileLock(path, 60_000).tryAcquire()).not.toBeNull();
  });
});
