import type { Message } from '@veridit/contracts';
import { EmailQueuePublisher } from '../domain/email-queue-publisher.js';
import type { EmailQueueLogger } from '../logger.js';

/**
 * Adaptador de desenvolvimento/testes: guarda as mensagens em memória e não
 * entrega nada de fato. Serve para exercitar produtores sem broker real.
 */
export class InMemoryEmailQueuePublisher extends EmailQueuePublisher {
  private readonly messages: Message[] = [];

  constructor(private readonly logger: EmailQueueLogger = console) {
    super();
    this.logger.warn(
      'Fila de e-mail em memória: as mensagens publicadas não serão entregues. ' +
        'Use QUEUE_PROVIDER=rabbitmq para entrega real.',
    );
  }

  async publish(message: Message): Promise<void> {
    this.messages.push({ ...message });
  }

  /** Mensagens publicadas desde a criação ou do último `clear()`. */
  get published(): readonly Message[] {
    return this.messages;
  }

  clear(): void {
    this.messages.length = 0;
  }

  async close(): Promise<void> {
    // Sem conexão com broker; nada a liberar.
  }
}
