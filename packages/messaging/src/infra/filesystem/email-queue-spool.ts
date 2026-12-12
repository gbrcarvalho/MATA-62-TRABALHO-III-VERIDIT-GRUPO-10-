import { randomUUID } from 'node:crypto';
import { mkdir, readdir, rename, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';

/** Prefixo dos arquivos em escrita; nunca são reivindicados pelo consumer. */
export const TEMPORARY_PREFIX = '.tmp-';

const MESSAGE_EXTENSION = '.json';

export type SpoolPaths = {
  root: string;
  new: string;
  processing: string;
  done: string;
  failed: string;
};

export type ClaimedSpoolMessage = {
  filename: string;
  path: string;
};

let sequence = 0;

/**
 * Caminhos do spool. O layout é sempre `<root>/new`, `<root>/processing`,
 * `<root>/done` e `<root>/failed`.
 */
export function spoolPaths(root: string): SpoolPaths {
  return {
    root,
    new: join(root, 'new'),
    processing: join(root, 'processing'),
    done: join(root, 'done'),
    failed: join(root, 'failed'),
  };
}

/** Garante que as quatro pastas do spool existem e devolve os caminhos. */
export async function ensureSpool(root: string): Promise<SpoolPaths> {
  const paths = spoolPaths(root);

  await Promise.all(Object.values(paths).map((directory) => mkdir(directory, { recursive: true })));

  return paths;
}

/**
 * Grava a mensagem em `new/` de forma atômica: escreve em um arquivo temporário
 * e só então renomeia para o nome final, para o consumer nunca ler JSON
 * truncado. O nome ordena por timestamp, sequência monotônica e UUID.
 */
export async function writeSpoolMessage(root: string, payload: unknown): Promise<string> {
  const paths = await ensureSpool(root);
  const filename = nextFilename();
  const target = join(paths.new, filename);
  const temporary = join(paths.new, `${TEMPORARY_PREFIX}${filename}`);

  await writeFile(temporary, JSON.stringify(payload), { encoding: 'utf8' });

  try {
    await rename(temporary, target);
  } catch (error) {
    await removeQuietly(temporary);
    throw error;
  }

  return target;
}

/**
 * Reivindica o próximo arquivo de `new/` movendo-o para `processing/`. Retorna
 * `null` quando não há mensagens ou quando outro processo reivindicou o arquivo
 * primeiro (`ENOENT`).
 */
export async function claimNext(root: string): Promise<ClaimedSpoolMessage | null> {
  const paths = spoolPaths(root);
  const filenames = await listSpoolMessages(paths.new);

  for (const filename of filenames) {
    const target = join(paths.processing, filename);

    try {
      await rename(join(paths.new, filename), target);
      return { filename, path: target };
    } catch (error) {
      if (isNotFound(error)) continue;
      throw error;
    }
  }

  return null;
}

/** Move uma mensagem reivindicada para `done/` após o processamento. */
export async function completeSpoolMessage(root: string, filename: string): Promise<void> {
  await moveMessage(root, 'done', filename);
}

/** Move uma mensagem reivindicada para `failed/` (payload inválido ou falha no envio). */
export async function failSpoolMessage(root: string, filename: string): Promise<void> {
  await moveMessage(root, 'failed', filename);
}

/**
 * Devolve ao `new/` as mensagens que ficaram em `processing/` (por exemplo, após
 * um crash). Deve ser chamado apenas no boot, com um único consumer por spool.
 * Retorna quantas mensagens voltaram.
 */
export async function requeueProcessing(root: string): Promise<number> {
  const paths = spoolPaths(root);
  const filenames = await listSpoolMessages(paths.processing);
  let requeued = 0;

  for (const filename of filenames) {
    try {
      await rename(join(paths.processing, filename), join(paths.new, filename));
      requeued += 1;
    } catch (error) {
      if (!isNotFound(error)) throw error;
    }
  }

  return requeued;
}

async function moveMessage(root: string, to: 'done' | 'failed', filename: string): Promise<void> {
  const paths = spoolPaths(root);

  try {
    await rename(join(paths.processing, filename), join(paths[to], filename));
  } catch (error) {
    if (!isNotFound(error)) throw error;
  }
}

async function listSpoolMessages(directory: string): Promise<string[]> {
  try {
    const entries = await readdir(directory, { withFileTypes: true });

    return entries
      .filter(
        (entry) =>
          entry.isFile() &&
          entry.name.endsWith(MESSAGE_EXTENSION) &&
          !entry.name.startsWith(TEMPORARY_PREFIX),
      )
      .map((entry) => entry.name)
      .sort();
  } catch (error) {
    if (isNotFound(error)) return [];
    throw error;
  }
}

function nextFilename(): string {
  const timestamp = Date.now().toString().padStart(13, '0');
  const order = (sequence++ % 1_000_000).toString().padStart(6, '0');

  return `${timestamp}-${order}-${randomUUID()}${MESSAGE_EXTENSION}`;
}

function isNotFound(error: unknown): boolean {
  return (
    typeof error === 'object' &&
    error !== null &&
    'code' in error &&
    (error as NodeJS.ErrnoException).code === 'ENOENT'
  );
}

async function removeQuietly(path: string): Promise<void> {
  try {
    await rm(path, { force: true });
  } catch {
    // Melhor esforço: o erro original do `rename` é o que importa.
  }
}
