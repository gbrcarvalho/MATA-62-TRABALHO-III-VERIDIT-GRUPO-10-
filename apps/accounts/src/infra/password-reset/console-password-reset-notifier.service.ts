import { Inject, Injectable, Logger } from '@nestjs/common';
import { PasswordResetMessage } from '../../domain/password-reset.js';
import { PasswordResetNotifier } from '../../domain/outbound-ports.js';
import { buildPasswordResetLink } from './build-password-reset-link.js';
import { MAIL_CONFIG } from './mail.config.js';
import type { MailConfig } from './mail.config.js';

/**
 * Notificador de desenvolvimento: escreve o link no log. O módulo impede o
 * uso deste provedor quando `NODE_ENV=production`.
 */
@Injectable()
export class ConsolePasswordResetNotifier implements PasswordResetNotifier {
  private readonly logger = new Logger(ConsolePasswordResetNotifier.name);

  constructor(@Inject(MAIL_CONFIG) private readonly config: MailConfig) {}

  async send(message: PasswordResetMessage): Promise<void> {
    const link = buildPasswordResetLink(this.config.passwordResetUrl, message.token);

    this.logger.log(`Password reset link for ${message.to}: ${link}`);
  }
}
