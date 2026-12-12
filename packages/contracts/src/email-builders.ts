import { escapeHtml } from './html.js';
import type { Message } from './message.js';

export type PurchaseConfirmationInput = {
  /** Nome do comprador. O renderer usa este campo no cumprimento. */
  name: string;
  email: string;
  packageName: string;
  creditAmount: number;
  purchaseId?: string;
};

export type PasswordResetEmailInput = {
  /** Nome do titular. O renderer usa este campo no cumprimento. */
  name: string;
  email: string;
  /** URL base da página de redefinição (sem o token). */
  resetUrl: string;
  token: string;
  expiresAt: Date;
};

/**
 * Mensagem de confirmação de compra. `name` e `subject` são texto puro; o
 * HTML final é montado pelo renderer do Serviço de Notificações.
 */
export function buildPurchaseConfirmationMessage(input: PurchaseConfirmationInput): Message {
  const { name, email, packageName, creditAmount, purchaseId } = input;
  const credits = creditAmount === 1 ? 'crédito liberado' : 'créditos liberados';
  const reference = purchaseId
    ? `\n<p>Referência da compra: <code>${escapeHtml(purchaseId)}</code>.</p>`
    : '';

  return {
    name,
    email,
    subject: `Compra confirmada — ${packageName}`,
    content: [
      `<p>Sua compra do pacote <strong>${escapeHtml(packageName)}</strong> foi confirmada.</p>`,
      `<p><strong>${creditAmount}</strong> ${credits}.${reference}</p>`,
      '<p>Os créditos já estão disponíveis na sua conta e podem ser usados para realizar novos registros.</p>',
    ].join('\n'),
  };
}

/**
 * Mensagem de redefinição de senha. O link é montado preservando uma eventual
 * query string da URL base e o token é codificado antes de entrar no HTML.
 */
export function buildPasswordResetMessage(input: PasswordResetEmailInput): Message {
  const { name, email, resetUrl, token, expiresAt } = input;
  const link = buildResetLink(resetUrl, token);
  const expiry = formatExpiry(expiresAt);

  return {
    name,
    email,
    subject: 'Redefinição de senha — Veridit',
    content: [
      '<p>Recebemos um pedido para redefinir a senha da sua conta no Veridit.</p>',
      `<p><a href="${escapeHtml(link)}">Redefinir minha senha</a></p>`,
      `<p>Se o botão não funcionar, copie e cole este endereço no navegador:<br><code>${escapeHtml(link)}</code></p>`,
      `<p>O link expira em ${escapeHtml(expiry)}.</p>`,
      '<p>Se você não fez esse pedido, ignore este e-mail. Sua senha permanece a mesma.</p>',
    ].join('\n'),
  };
}

export function buildResetLink(resetUrl: string, token: string): string {
  const separator = resetUrl.includes('?') ? '&' : '?';
  return `${resetUrl}${separator}token=${encodeURIComponent(token)}`;
}

const EXPIRY_FORMATTER = new Intl.DateTimeFormat('pt-BR', {
  dateStyle: 'short',
  timeStyle: 'short',
  timeZone: 'America/Sao_Paulo',
});

function formatExpiry(date: Date): string {
  return `${EXPIRY_FORMATTER.format(date)} (horário de Brasília)`;
}
