import { Injectable } from '@nestjs/common';
import type { Message } from '@veridit/contracts';
import { EmailMessage } from '../../domain/message.js';
import { EmailRenderer } from '../../domain/ports/email-renderer.js';

const BRAND_NAME = 'Veridit';

@Injectable()
export class HtmlEmailRenderer extends EmailRenderer {
  render(message: Message): EmailMessage {
    return {
      name: message.name,
      email: message.email,
      subject: message.subject,
      html: this.buildHtml(message),
    };
  }

  private buildHtml(message: Message): string {
    const greeting = message.name.trim() ? `Olá, ${escapeHtml(message.name.trim())}!` : 'Olá!';

    return `<!doctype html>
<html lang="pt-BR">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <title>${escapeHtml(message.subject)}</title>
  </head>
  <body style="margin: 0; padding: 0; background-color: #f4f5f7; font-family: Arial, Helvetica, sans-serif; color: #1f2933;">
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background-color: #f4f5f7; padding: 24px 0;">
      <tr>
        <td align="center">
          <table role="presentation" width="600" cellspacing="0" cellpadding="0" style="max-width: 600px; width: 100%; background-color: #ffffff; border-radius: 8px; overflow: hidden;">
            <tr>
              <td style="background-color: #1f3a5f; padding: 20px 32px;">
                <span style="font-size: 22px; font-weight: bold; color: #ffffff; letter-spacing: 0.5px;">${BRAND_NAME}</span>
              </td>
            </tr>
            <tr>
              <td style="padding: 32px;">
                <p style="margin: 0 0 16px; font-size: 16px; line-height: 1.5;">${greeting}</p>
                <div style="font-size: 16px; line-height: 1.5;">${message.content}</div>
              </td>
            </tr>
            <tr>
              <td style="padding: 20px 32px; border-top: 1px solid #e4e7eb; font-size: 12px; color: #7b8794;">
                <p style="margin: 0;">Este e-mail foi enviado automaticamente pelo ${BRAND_NAME}.</p>
                <p style="margin: 8px 0 0;">Por favor, não responda esta mensagem.</p>
              </td>
            </tr>
          </table>
        </td>
      </tr>
    </table>
  </body>
</html>`;
  }
}

function escapeHtml(value: string): string {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}
