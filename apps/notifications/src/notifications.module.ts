import { Module } from '@nestjs/common';
import { SendEmailService } from './application/send-email.service.js';
import { EmailRenderer } from './domain/ports/email-renderer.js';
import { EmailSender } from './domain/ports/email-sender.js';
import { MessageConsumer } from './domain/ports/message-consumer.js';
import {
  NOTIFICATIONS_CONFIG,
  loadNotificationsConfig,
} from './infra/config/notifications.config.js';
import { MessageConsumerLifecycle } from './infra/consumers/message-consumer.lifecycle.js';
import { MockMessageConsumer } from './infra/consumers/mock-message-consumer.js';
import { RabbitMQConsumer } from './infra/consumers/rabbitmq-message-consumer.js';
import { NodemailerEmailSender } from './infra/mail/nodemailer-email-sender.js';
import { HtmlEmailRenderer } from './infra/renderers/html-email-renderer.js';

const notificationsConfig = loadNotificationsConfig();

const messageConsumerProvider =
  notificationsConfig.queue.provider === 'rabbitmq'
    ? { provide: MessageConsumer, useClass: RabbitMQConsumer }
    : { provide: MessageConsumer, useClass: MockMessageConsumer };

@Module({
  providers: [
    { provide: NOTIFICATIONS_CONFIG, useValue: notificationsConfig },
    { provide: EmailRenderer, useClass: HtmlEmailRenderer },
    { provide: EmailSender, useClass: NodemailerEmailSender },
    messageConsumerProvider,
    SendEmailService,
    MessageConsumerLifecycle,
  ],
})
export class NotificationsModule {}
