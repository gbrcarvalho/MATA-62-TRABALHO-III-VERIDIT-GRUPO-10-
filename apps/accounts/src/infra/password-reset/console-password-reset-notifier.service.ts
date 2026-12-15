import { Inject, Injectable, Logger } from '@nestjs/common';
import { buildPasswordResetMessage } from '@veridit/contracts';
import { PasswordResetMessage } from '../../domain/password-reset.js';
import { PasswordResetNotifier } from '../../domain/outbound-ports.js';
import { MAIL_CONFIG } from './mail.config.js';
import type { MailConfig } from './mail.config.js';

/**
 * Usado quando `QUEUE_PROVIDER=memory`, que não entrega mensagens. Em vez de
 * publicar, escreve no log a mensagem que seria publicada na fila.
 */
@Injectable()
export class ConsolePasswordResetNotifier implements PasswordResetNotifier {
  private readonly logger = new Logger(ConsolePasswordResetNotifier.name);

  constructor(@Inject(MAIL_CONFIG) private readonly config: MailConfig) {}

  async send(message: PasswordResetMessage): Promise<void> {
    const mail = buildPasswordResetMessage({
      name: message.name,
      email: message.to,
      resetUrl: this.config.passwordResetUrl,
      token: message.token,
      expiresAt: message.expiresAt,
    });

    this.logger.log(
      `Mensagem de redefinição de senha (não publicada, QUEUE_PROVIDER=memory): ${JSON.stringify(mail)}`,
    );
  }
}
