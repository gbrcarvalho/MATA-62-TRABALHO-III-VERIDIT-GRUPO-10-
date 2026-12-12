import { Module, type Provider } from '@nestjs/common';
import type { QueueProvider } from '@veridit/messaging';
import { SendEmailService } from './application/send-email.service.js';
import { EmailRenderer } from './domain/ports/email-renderer.js';
import { EmailSender } from './domain/ports/email-sender.js';
import { MessageConsumer } from './domain/ports/message-consumer.js';
import {
  NOTIFICATIONS_CONFIG,
  loadNotificationsConfig,
} from './infra/config/notifications.config.js';
import { FilesystemMessageConsumer } from './infra/consumers/filesystem-message-consumer.js';
import { MessageConsumerLifecycle } from './infra/consumers/message-consumer.lifecycle.js';
import { MockMessageConsumer } from './infra/consumers/mock-message-consumer.js';
import { RabbitMQConsumer } from './infra/consumers/rabbitmq-message-consumer.js';
import { NodemailerEmailSender } from './infra/mail/nodemailer-email-sender.js';
import { HtmlEmailRenderer } from './infra/renderers/html-email-renderer.js';

const notificationsConfig = loadNotificationsConfig();

/** Seleciona o consumer conforme `QUEUE_PROVIDER`. */
export function selectMessageConsumer(provider: QueueProvider): Provider {
  switch (provider) {
    case 'rabbitmq':
      return { provide: MessageConsumer, useClass: RabbitMQConsumer };
    case 'filesystem':
      return { provide: MessageConsumer, useClass: FilesystemMessageConsumer };
    case 'memory':
      return { provide: MessageConsumer, useClass: MockMessageConsumer };
  }
}

const messageConsumerProvider = selectMessageConsumer(notificationsConfig.queue.provider);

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
