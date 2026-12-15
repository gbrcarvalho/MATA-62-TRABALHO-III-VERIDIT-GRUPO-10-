export const MAIL_CONFIG = 'MAIL_CONFIG';

export const DEFAULT_PASSWORD_RESET_URL = 'http://localhost:3000/reset-password';

export type MailConfig = {
  passwordResetUrl: string;
};

/**
 * Lê a URL base do link de redefinição. O envio em si é decidido por
 * `QUEUE_PROVIDER` (ver `accounts.module.ts`).
 */
export function loadMailConfig(env: NodeJS.ProcessEnv = process.env): MailConfig {
  return {
    passwordResetUrl: env.PASSWORD_RESET_URL?.trim() || DEFAULT_PASSWORD_RESET_URL,
  };
}
