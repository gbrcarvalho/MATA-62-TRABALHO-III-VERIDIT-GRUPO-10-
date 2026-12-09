import type { Message } from '@veridit/contracts';

/**
 * Porta de publicação de mensagens de e-mail na fila (ADR-012).
 * Os produtores dependem desta abstração para não conhecer o broker.
 */
export abstract class EmailQueuePublisher {
  abstract publish(message: Message): Promise<void>;

  /**
   * Libera recursos de transporte (conexão/canal). Deve ser idempotente: chamar
   * mais de uma vez não pode falhar. Adaptadores sem recursos fazem no-op.
   */
  abstract close(): Promise<void>;
}
