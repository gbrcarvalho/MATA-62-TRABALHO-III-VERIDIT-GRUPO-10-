import type { Message } from '@veridit/contracts';
import type { EmailQueueConfig } from '../../config/email-queue.config.js';
import { EmailQueuePublisher } from '../../domain/email-queue-publisher.js';
import { writeSpoolMessage } from './email-queue-spool.js';

/** Só o diretório do spool é necessário para publicar em disco. */
export type FilesystemEmailQueueConfig = Pick<EmailQueueConfig, 'spoolDirectory'>;

/**
 * Publica mensagens de e-mail em um diretório de spool local (ADR-012). Serve
 * para desenvolvimento/demonstração sem RabbitMQ e não é suportado em produção:
 * o spool é local à máquina e contém dados pessoais.
 */
export class FilesystemEmailQueuePublisher extends EmailQueuePublisher {
  private readonly directory: string;

  constructor(config: FilesystemEmailQueueConfig) {
    super();
    this.directory = config.spoolDirectory;
  }

  async publish(message: Message): Promise<void> {
    await writeSpoolMessage(this.directory, message);
  }

  async close(): Promise<void> {
    // Sem conexão com broker: os arquivos do spool não precisam de fechamento.
  }
}
