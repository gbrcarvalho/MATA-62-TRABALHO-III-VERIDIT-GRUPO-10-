export const MAIL_CONFIG = 'MAIL_CONFIG';

export const DEFAULT_PASSWORD_RESET_URL = 'http://localhost:3000/reset-password';

export type MailProvider = 'console' | 'brevo' | 'queue';

export type MailConfig = {
  provider: MailProvider;
  passwordResetUrl: string;
  brevoApiKey?: string;
  mailFromEmail?: string;
  mailFromName?: string;
};

/**
 * Seleciona o provedor de e-mail. `console` só é aceito fora de produção;
 * `brevo` exige as credenciais e o remetente configurados; `queue` publica na
 * fila compartilhada (a configuração da fila é lida só quando necessário).
 */
export function loadMailConfig(env: NodeJS.ProcessEnv = process.env): MailConfig {
  const isProduction = env.NODE_ENV === 'production';
  const rawProvider = (env.MAIL_PROVIDER ?? 'console').trim().toLowerCase();
  const passwordResetUrl = env.PASSWORD_RESET_URL?.trim() || DEFAULT_PASSWORD_RESET_URL;

  if (rawProvider !== 'console' && rawProvider !== 'brevo' && rawProvider !== 'queue') {
    throw new Error(`MAIL_PROVIDER inválido: "${rawProvider}" (use "console", "brevo" ou "queue")`);
  }

  if (isProduction && rawProvider === 'console') {
    throw new Error('MAIL_PROVIDER=console não é permitido em produção');
  }

  if (rawProvider === 'console' || rawProvider === 'queue') {
    return { provider: rawProvider, passwordResetUrl };
  }

  const requiredVariables = ['BREVO_API_KEY', 'MAIL_FROM_EMAIL', 'MAIL_FROM_NAME'] as const;
  const missing = requiredVariables.filter((name) => !env[name]?.trim());

  if (missing.length > 0) {
    throw new Error(
      `Configuração de e-mail ausente para MAIL_PROVIDER=brevo: ${missing.join(', ')}`,
    );
  }

  return {
    provider: 'brevo',
    passwordResetUrl,
    brevoApiKey: env.BREVO_API_KEY!.trim(),
    mailFromEmail: env.MAIL_FROM_EMAIL!.trim(),
    mailFromName: env.MAIL_FROM_NAME!.trim(),
  };
}
