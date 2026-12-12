import { Inject, Injectable } from '@nestjs/common';
import { buildPasswordResetMessage } from '@veridit/contracts';
import { EmailQueuePublisher } from '@veridit/messaging';
import { PasswordResetMessage } from '../../domain/password-reset.js';
import { PasswordResetNotifier } from '../../domain/outbound-ports.js';
import { MAIL_CONFIG } from './mail.config.js';
import type { MailConfig } from './mail.config.js';

/**
 * Publica o e-mail de redefinição na fila compartilhada (ADR-012). O HTML final
 * é montado pelo Serviço de Notificações a partir do contrato `Message`.
 */
@Injectable()
export class QueuePasswordResetNotifier implements PasswordResetNotifier {
  constructor(
    private readonly emailQueue: EmailQueuePublisher,
    @Inject(MAIL_CONFIG) private readonly config: MailConfig,
  ) {}

  async send(message: PasswordResetMessage): Promise<void> {
    await this.emailQueue.publish(
      buildPasswordResetMessage({
        name: message.name,
        email: message.to,
        resetUrl: this.config.passwordResetUrl,
        token: message.token,
        expiresAt: message.expiresAt,
      }),
    );
  }
}
