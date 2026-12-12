import { Injectable, Logger, OnApplicationBootstrap, OnApplicationShutdown } from '@nestjs/common';
import { SendEmailService } from '../../application/send-email.service.js';
import { MessageConsumer } from '../../domain/ports/message-consumer.js';

@Injectable()
export class MessageConsumerLifecycle implements OnApplicationBootstrap, OnApplicationShutdown {
  private readonly logger = new Logger(MessageConsumerLifecycle.name);

  constructor(
    private readonly consumer: MessageConsumer,
    private readonly sendEmailService: SendEmailService,
  ) {}

  async onApplicationBootstrap(): Promise<void> {
    await this.consumer.start((message) => this.sendEmailService.execute(message));
    this.logger.log('Consumidor de mensagens iniciado');
  }

  async onApplicationShutdown(): Promise<void> {
    await this.consumer.stop();
    this.logger.log('Consumidor de mensagens encerrado');
  }
}
