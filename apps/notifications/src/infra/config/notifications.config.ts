import { loadEmailQueueConfig, type EmailQueueConfig } from '@veridit/messaging';

export const NOTIFICATIONS_CONFIG = Symbol('NOTIFICATIONS_CONFIG');

export type MailConfig = {
  host: string;
  port: number;
  secure: boolean;
  user?: string;
  pass?: string;
  fromEmail: string;
  fromName: string;
};

export type NotificationsConfig = {
  /** Fila de e-mail compartilhada com os produtores (ADR-012). */
  queue: EmailQueueConfig;
  mail: MailConfig;
};

const DEFAULT_SMTP_PORT = 1025;
const DEFAULT_FROM_EMAIL = 'no-reply@veridit.local';
const DEFAULT_FROM_NAME = 'Veridit';

export function loadNotificationsConfig(env: NodeJS.ProcessEnv = process.env): NotificationsConfig {
  const nodeEnv = env.NODE_ENV?.trim() || 'development';
  const queue = loadEmailQueueConfig(env);

  const smtpUser = optional(env.SMTP_USER);
  const smtpPass = optional(env.SMTP_PASS);

  if (nodeEnv === 'production' && (!smtpUser || !smtpPass)) {
    throw new Error('SMTP_USER e SMTP_PASS são obrigatórios em produção');
  }

  return {
    queue,
    mail: {
      host: optional(env.SMTP_HOST) ?? 'localhost',
      port: parsePort(env.SMTP_PORT),
      secure: optional(env.SMTP_SECURE) === 'true',
      user: smtpUser,
      pass: smtpPass,
      fromEmail: optional(env.MAIL_FROM_EMAIL) ?? DEFAULT_FROM_EMAIL,
      fromName: optional(env.MAIL_FROM_NAME) ?? DEFAULT_FROM_NAME,
    },
  };
}

function parsePort(value: string | undefined): number {
  if (!optional(value)) return DEFAULT_SMTP_PORT;

  const port = Number(value);
  if (!Number.isInteger(port) || port <= 0 || port > 65535) {
    throw new Error(`SMTP_PORT inválida: ${value}`);
  }

  return port;
}

function optional(value: string | undefined): string | undefined {
  const trimmed = value?.trim();
  return trimmed ? trimmed : undefined;
}
