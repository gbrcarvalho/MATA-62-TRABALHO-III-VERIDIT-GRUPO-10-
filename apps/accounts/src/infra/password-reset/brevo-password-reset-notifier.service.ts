import { Inject, Injectable } from '@nestjs/common';
import { PasswordResetMessage } from '../../domain/password-reset.js';
import { PasswordResetNotifier } from '../../domain/outbound-ports.js';
import { buildPasswordResetLink } from './build-password-reset-link.js';
import { MAIL_CONFIG } from './mail.config.js';
import type { MailConfig } from './mail.config.js';

export const BREVO_SEND_EMAIL_URL = 'https://api.brevo.com/v3/smtp/email';

export type BrevoEmailPayload = {
  sender: { email: string; name: string };
  to: Array<{ email: string }>;
  subject: string;
  htmlContent: string;
  textContent: string;
};

@Injectable()
export class BrevoPasswordResetNotifier implements PasswordResetNotifier {
  constructor(@Inject(MAIL_CONFIG) private readonly config: MailConfig) {}

  async send(message: PasswordResetMessage): Promise<void> {
    const link = buildPasswordResetLink(this.config.passwordResetUrl, message.token);

    const response = await fetch(BREVO_SEND_EMAIL_URL, {
      method: 'POST',
      headers: {
        'api-key': this.config.brevoApiKey!,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(this.buildPayload(message, link)),
    });

    if (!response.ok) {
      throw new Error(`Brevo email request failed with status ${response.status}`);
    }
  }

  private buildPayload(message: PasswordResetMessage, link: string): BrevoEmailPayload {
    return {
      sender: {
        email: this.config.mailFromEmail!,
        name: this.config.mailFromName!,
      },
      to: [{ email: message.to }],
      subject: 'Redefinição de senha — Veridit',
      htmlContent: [
        '<p>Recebemos uma solicitação para redefinir a senha da sua conta no Veridit.</p>',
        `<p><a href="${link}">Clique aqui para criar uma nova senha</a>.</p>`,
        '<p>O link expira em 1 hora. Se você não solicitou a alteração, ignore este e-mail.</p>',
      ].join(''),
      textContent: [
        'Recebemos uma solicitação para redefinir a senha da sua conta no Veridit.',
        `Acesse o link para criar uma nova senha: ${link}`,
        'O link expira em 1 hora. Se você não solicitou a alteração, ignore este e-mail.',
      ].join('\n'),
    };
  }
}
