import { Injectable, Logger, OnApplicationShutdown } from '@nestjs/common';
import { EmailQueuePublisher } from '@veridit/messaging';

/**
 * Fecha a conexão/canal da fila de e-mail no encerramento da aplicação. Erros
 * de fechamento são logados e não impedem o shutdown.
 */
@Injectable()
export class EmailQueueLifecycle implements OnApplicationShutdown {
  private readonly logger = new Logger(EmailQueueLifecycle.name);

  constructor(private readonly publisher: EmailQueuePublisher) {}

  async onApplicationShutdown(): Promise<void> {
    try {
      await this.publisher.close();
      this.logger.log('Conexão da fila de e-mail encerrada');
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      this.logger.warn(`Falha ao fechar a fila de e-mail: ${message}`);
    }
  }
}
