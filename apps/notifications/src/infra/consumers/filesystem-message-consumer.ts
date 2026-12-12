import { Inject, Injectable, Logger } from '@nestjs/common';
import { readFile } from 'node:fs/promises';
import { parseMessage, type Message } from '@veridit/contracts';
import {
  type ClaimedSpoolMessage,
  claimNext,
  completeSpoolMessage,
  ensureSpool,
  failSpoolMessage,
  requeueProcessing,
} from '@veridit/messaging';
import { MessageConsumer, MessageHandler } from '../../domain/ports/message-consumer.js';
import { NOTIFICATIONS_CONFIG } from '../config/notifications.config.js';
import type { NotificationsConfig } from '../config/notifications.config.js';

/**
 * Consome a fila de e-mail de um diretório de spool local (provider
 * `filesystem`). Cada tick reivindica os arquivos de `new/` em ordem, processa
 * um por vez e move para `done/` ou `failed/`. Não há retry nesta etapa.
 *
 * Deve existir no máximo um consumer por spool: o boot devolve `processing/`
 * para `new/` e poderia roubar uma mensagem em voo de outro processo.
 */
@Injectable()
export class FilesystemMessageConsumer extends MessageConsumer {
  private readonly logger = new Logger(FilesystemMessageConsumer.name);
  private timer: NodeJS.Timeout | null = null;
  private currentTick: Promise<void> | null = null;
  private stopping = false;

  constructor(@Inject(NOTIFICATIONS_CONFIG) private readonly config: NotificationsConfig) {
    super();
  }

  async start(handler: MessageHandler): Promise<void> {
    this.handler = handler;
    this.stopping = false;

    const directory = this.config.queue.spoolDirectory;
    await ensureSpool(directory);

    const requeued = await requeueProcessing(directory);
    if (requeued > 0) {
      this.logger.log(`${requeued} mensagem(ns) recuperada(s) de processing/`);
    }

    this.timer = setInterval(() => {
      void this.runTick();
    }, this.config.queue.pollIntervalMs);

    this.logger.log(
      `Consumindo spool "${directory}" a cada ${this.config.queue.pollIntervalMs} ms`,
    );
  }

  async stop(): Promise<void> {
    this.stopping = true;

    if (this.timer) {
      clearInterval(this.timer);
      this.timer = null;
    }

    await this.currentTick;
    this.handler = null;

    this.logger.log('Consumidor do spool encerrado');
  }

  private async runTick(): Promise<void> {
    if (this.currentTick) return;

    this.currentTick = this.tick()
      .catch((error: unknown) => {
        this.logger.error(`Falha no ciclo do spool: ${errorMessage(error)}`);
      })
      .finally(() => {
        this.currentTick = null;
      });

    await this.currentTick;
  }

  private async tick(): Promise<void> {
    const directory = this.config.queue.spoolDirectory;

    while (!this.stopping) {
      const claimed = await claimNext(directory);
      if (!claimed) return;

      await this.processMessage(directory, claimed);
    }
  }

  private async processMessage(directory: string, claimed: ClaimedSpoolMessage): Promise<void> {
    let message: Message;

    try {
      const raw = await readFile(claimed.path, 'utf8');
      message = parseMessage(raw);
    } catch (error) {
      if (isNotFound(error)) return;

      // Não loga o erro cru: a mensagem do JSON.parse pode conter o payload.
      this.logger.error(
        `Mensagem "${claimed.filename}" descartada para failed/ (payload inválido)`,
      );
      await failSpoolMessage(directory, claimed.filename);
      return;
    }

    try {
      await this.onMessage(message);
      await completeSpoolMessage(directory, claimed.filename);
    } catch (error) {
      this.logger.error(`Falha ao processar "${claimed.filename}": ${errorMessage(error)}`);
      await failSpoolMessage(directory, claimed.filename);
    }
  }
}

function isNotFound(error: unknown): boolean {
  return (
    typeof error === 'object' &&
    error !== null &&
    'code' in error &&
    (error as NodeJS.ErrnoException).code === 'ENOENT'
  );
}

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}
