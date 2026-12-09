import { Inject, Injectable, Logger } from '@nestjs/common';
import { connect, type Channel, type ChannelModel, type ConsumeMessage } from 'amqplib';
import { parseMessage } from '@veridit/contracts';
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
    if (!this.config.rabbitmqUrl) {
      throw new Error('RABBITMQ_URL é obrigatória para o consumidor RabbitMQ');
    }

    this.handler = handler;
    this.connection = await connect(this.config.rabbitmqUrl);
    this.channel = await this.connection.createChannel();

    await this.channel.assertExchange(this.config.rabbitmqExchange, 'topic', {
      durable: true,
    });
    await this.channel.assertQueue(this.config.rabbitmqEmailQueue, {
      durable: true,
    });
    await this.channel.bindQueue(
      this.config.rabbitmqEmailQueue,
      this.config.rabbitmqExchange,
      this.config.rabbitmqRoutingKey,
    );
    await this.channel.prefetch(1);
    await this.channel.consume(this.config.rabbitmqEmailQueue, (message) => {
      void this.handleDelivery(message);
    });

    this.logger.log(
      `Consumindo "${this.config.rabbitmqEmailQueue}" de "${this.config.rabbitmqExchange}"`,
    );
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
      this.channel?.nack(message, false, false);
    }
  }
}

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}
