import { randomBytes } from 'node:crypto';
import { mkdir, readFile, rename, rm, writeFile } from 'node:fs/promises';
import { dirname } from 'node:path';

const MAX_ATTEMPTS = 5;
const RETRYABLE_CODES = new Set(['EPERM', 'EBUSY']);

export async function readTextIfExists(path: string): Promise<string | null> {
  try {
    return await withRetry(() => readFile(path, 'utf-8'));
  } catch (error) {
    if (errorCode(error) === 'ENOENT') return null;
    throw error;
  }
}

export async function writeTextAtomic(path: string, content: string): Promise<void> {
  await mkdir(dirname(path), { recursive: true });

  const temporary = `${path}.tmp-${process.pid}-${randomBytes(6).toString('hex')}`;
  await writeFile(temporary, content, 'utf-8');

  try {
    await withRetry(() => rename(temporary, path));
  } catch (error) {
    await rm(temporary, { force: true });
    throw error;
  }
}

export function writeJsonAtomic(path: string, value: unknown): Promise<void> {
  return writeTextAtomic(path, `${JSON.stringify(value, null, 2)}\n`);
}

async function withRetry<T>(operation: () => Promise<T>): Promise<T> {
  for (let attempt = 1; ; attempt += 1) {
    try {
      return await operation();
    } catch (error) {
      const retryable = RETRYABLE_CODES.has(errorCode(error) ?? '');

      if (!retryable || attempt >= MAX_ATTEMPTS) throw error;

      await new Promise((resolve) => setTimeout(resolve, 20 * attempt));
    }
  }
}

function errorCode(error: unknown): string | undefined {
  return (error as NodeJS.ErrnoException | null)?.code;
}
