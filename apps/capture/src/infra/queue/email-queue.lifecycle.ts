import { Inject, Injectable, Logger, OnApplicationShutdown } from '@nestjs/common';
import { EmailQueuePublisher } from '@veridit/messaging';
import { errorMessage } from '../../application/error-message.js';

@Injectable()
export class EmailQueueLifecycle implements OnApplicationShutdown {
  private readonly logger = new Logger(EmailQueueLifecycle.name);

  constructor(@Inject(EmailQueuePublisher) private readonly publisher: EmailQueuePublisher) {}

  async onApplicationShutdown(): Promise<void> {
    try {
      await this.publisher.close();
    } catch (error) {
      this.logger.warn(`Falha ao fechar a fila de e-mail: ${errorMessage(error)}`);
    }
  }
}
