import { mkdir, rm, stat, writeFile } from 'node:fs/promises';
import { dirname } from 'node:path';

export class FileLock {
  constructor(
    private readonly path: string,
    private readonly staleAfterMs: number,
  ) {}

  async tryAcquire(): Promise<(() => Promise<void>) | null> {
    await mkdir(dirname(this.path), { recursive: true });

    if (!(await this.create())) {
      if (!(await this.isStale())) return null;

      await rm(this.path, { force: true });

      if (!(await this.create())) return null;
    }

    return () => rm(this.path, { force: true });
  }

  private async create(): Promise<boolean> {
    try {
      await writeFile(this.path, String(process.pid), { flag: 'wx' });
      return true;
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === 'EEXIST') return false;
      throw error;
    }
  }

  private async isStale(): Promise<boolean> {
    try {
      const info = await stat(this.path);
      return Date.now() - info.mtimeMs > this.staleAfterMs;
    } catch {
      return true;
    }
  }
}
