import type { Message } from '@veridit/contracts';

export type MessageHandler = (message: Message) => Promise<void>;

export abstract class MessageConsumer {
  protected handler: MessageHandler | null = null;

  abstract start(handler: MessageHandler): Promise<void>;
  abstract stop(): Promise<void>;

  protected async onMessage(message: Message): Promise<void> {
    if (!this.handler) throw new Error('MessageConsumer não foi iniciado');
    await this.handler(message);
  }
}
