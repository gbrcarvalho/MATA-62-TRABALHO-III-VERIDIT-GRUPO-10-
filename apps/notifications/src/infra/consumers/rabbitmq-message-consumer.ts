import { Inject, Injectable, Logger } from '@nestjs/common';
import { connect, type Channel, type ChannelModel, type ConsumeMessage } from 'amqplib';
import { parseMessage } from '@veridit/contracts';
import { declareEmailQueueTopology } from '@veridit/messaging';
import { MessageConsumer, MessageHandler } from '../../domain/ports/message-consumer.js';
import { NOTIFICATIONS_CONFIG } from '../config/notifications.config.js';
import type { NotificationsConfig } from '../config/notifications.config.js';

@Injectable()
export class RabbitMQConsumer extends MessageConsumer {
  private readonly logger = new Logger(RabbitMQConsumer.name);
  private connection: ChannelModel | null = null;
  private channel: Channel | null = null;

  constructor(@Inject(NOTIFICATIONS_CONFIG) private readonly config: NotificationsConfig) {
    super();
  }

  async start(handler: MessageHandler): Promise<void> {
    const queue = this.config.queue;

    if (!queue.rabbitmqUrl) {
      throw new Error('RABBITMQ_URL é obrigatória para o consumidor RabbitMQ');
    }

    this.handler = handler;
    this.connection = await connect(queue.rabbitmqUrl);
    this.channel = await this.connection.createChannel();

    await declareEmailQueueTopology(this.channel, queue);
    await this.channel.prefetch(queue.prefetch);
    await this.channel.consume(queue.queue, (message) => {
      void this.handleDelivery(message);
    });

    this.logger.log(`Consumindo "${queue.queue}" de "${queue.exchange}"`);
  }

  async stop(): Promise<void> {
    try {
      await this.channel?.close();
    } catch (error) {
      this.logger.warn(`Falha ao fechar o canal: ${errorMessage(error)}`);
    }

    try {
      await this.connection?.close();
    } catch (error) {
      this.logger.warn(`Falha ao fechar a conexão: ${errorMessage(error)}`);
    }

    this.channel = null;
    this.connection = null;
    this.handler = null;
  }

  private async handleDelivery(message: ConsumeMessage | null): Promise<void> {
    if (!message) {
      this.logger.warn('Consumidor cancelado pelo broker');
      return;
    }

    try {
      const parsed = parseMessage(message.content);
      await this.onMessage(parsed);
      this.channel?.ack(message);
    } catch (error) {
      this.logger.error(`Falha ao processar mensagem: ${errorMessage(error)}`);
      // Sem requeue: a fila principal tem DLX, então a mensagem vai para a DLQ.
      this.channel?.nack(message, false, false);
    }
  }
}

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}
