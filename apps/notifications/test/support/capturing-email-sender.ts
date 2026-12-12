import { EmailMessage } from '../../src/domain/message.js';
import { EmailSender } from '../../src/domain/ports/email-sender.js';

export class CapturingEmailSender extends EmailSender {
  readonly messages: EmailMessage[] = [];

  async send(message: EmailMessage): Promise<void> {
    this.messages.push(message);
  }
}
