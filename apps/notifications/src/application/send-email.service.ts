import { Injectable, Logger } from '@nestjs/common';
import type { Message } from '@veridit/contracts';
import { EmailRenderer } from '../domain/ports/email-renderer.js';
import { EmailSender } from '../domain/ports/email-sender.js';

@Injectable()
export class SendEmailService {
  private readonly logger = new Logger(SendEmailService.name);

  constructor(
    private readonly renderer: EmailRenderer,
    private readonly sender: EmailSender,
  ) {}

  async execute(message: Message): Promise<void> {
    const email = this.renderer.render(message);
    await this.sender.send(email);
    this.logger.log(`E-mail "${email.subject}" enviado para ${email.email}`);
  }
}
