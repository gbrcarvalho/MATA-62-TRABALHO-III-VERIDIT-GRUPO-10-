import { Injectable, Logger } from '@nestjs/common';
import type { Message } from '@veridit/contracts';
import { MessageConsumer, MessageHandler } from '../../domain/ports/message-consumer.js';

@Injectable()
export class MockMessageConsumer extends MessageConsumer {
  private readonly logger = new Logger(MockMessageConsumer.name);

  async start(handler: MessageHandler): Promise<void> {
    this.handler = handler;
    this.logger.log('Consumidor em memória iniciado');
  }

  async stop(): Promise<void> {
    this.handler = null;
    this.logger.log('Consumidor em memória encerrado');
  }

  async deliver(message: Message): Promise<void> {
    await this.onMessage(message);
  }
}
