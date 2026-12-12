import { Inject, Injectable } from '@nestjs/common';
import { createTransport, type Transporter } from 'nodemailer';
import { EmailMessage } from '../../domain/message.js';
import { EmailSender } from '../../domain/ports/email-sender.js';
import { NOTIFICATIONS_CONFIG } from '../config/notifications.config.js';
import type { MailConfig, NotificationsConfig } from '../config/notifications.config.js';

@Injectable()
export class NodemailerEmailSender extends EmailSender {
  private readonly transporter: Transporter;
  private readonly mail: MailConfig;

  constructor(@Inject(NOTIFICATIONS_CONFIG) config: NotificationsConfig) {
    super();
    this.mail = config.mail;
    this.transporter = createTransport({
      host: this.mail.host,
      port: this.mail.port,
      secure: this.mail.secure,
      auth: this.mail.user ? { user: this.mail.user, pass: this.mail.pass } : undefined,
    });
  }

  async send(message: EmailMessage): Promise<void> {
    await this.transporter.sendMail({
      from: { name: this.mail.fromName, address: this.mail.fromEmail },
      to: { name: message.name, address: message.email },
      subject: message.subject,
      html: message.html,
    });
  }
}
