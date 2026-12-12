import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

export type QueueProvider = 'memory' | 'rabbitmq' | 'filesystem';

export type EmailQueueConfig = {
  provider: QueueProvider;
  rabbitmqUrl?: string;
  exchange: string;
  queue: string;
  routingKey: string;
  prefetch: number;
  deadLetterExchange: string;
  deadLetterQueue: string;
  deadLetterRoutingKey: string;
  /** Diretório do spool usado pelo provider `filesystem`. */
  spoolDirectory: string;
  /** Intervalo de polling do consumer `filesystem`, em milissegundos. */
  pollIntervalMs: number;
};

export const EMAIL_QUEUE_DEFAULTS = {
  exchange: 'veridit.notifications',
  queue: 'notifications.email',
  routingKey: 'email.requested',
  prefetch: 1,
  pollIntervalMs: 1000,
} as const;

/**
 * Spool padrão do provider `filesystem`. Fica em `os.tmpdir()` porque o
 * transporte é exclusivamente local; produtores e consumer precisam apontar
 * para o mesmo diretório.
 */
export const DEFAULT_SPOOL_DIRECTORY = join(tmpdir(), 'veridit-email-queue');

/**
 * Lê a configuração compartilhada da fila de e-mail. `memory` é o padrão de
 * desenvolvimento/testes; em produção ele é proibido para não descartar
 * mensagens silenciosamente. `filesystem` também é proibido em produção.
 */
export function loadEmailQueueConfig(env: NodeJS.ProcessEnv = process.env): EmailQueueConfig {
  const nodeEnv = optional(env.NODE_ENV) ?? 'development';
  const provider = parseProvider(env.QUEUE_PROVIDER);
  const rabbitmqUrl = optional(env.RABBITMQ_URL);

  if (provider === 'memory' && nodeEnv === 'production') {
    throw new Error(
      'QUEUE_PROVIDER=memory não é permitido em produção: mensagens seriam descartadas',
    );
  }

  if (provider === 'filesystem' && nodeEnv === 'production') {
    throw new Error(
      'QUEUE_PROVIDER=filesystem não é permitido em produção: o spool é local e contém dados pessoais',
    );
  }

  if (provider === 'rabbitmq' && !rabbitmqUrl) {
    throw new Error('RABBITMQ_URL é obrigatória quando QUEUE_PROVIDER=rabbitmq');
  }

  const exchange = optional(env.RABBITMQ_EMAIL_EXCHANGE) ?? EMAIL_QUEUE_DEFAULTS.exchange;
  const queue = optional(env.RABBITMQ_EMAIL_QUEUE) ?? EMAIL_QUEUE_DEFAULTS.queue;
  const routingKey = optional(env.RABBITMQ_EMAIL_ROUTING_KEY) ?? EMAIL_QUEUE_DEFAULTS.routingKey;

  return {
    provider,
    rabbitmqUrl,
    exchange,
    queue,
    routingKey,
    prefetch: parsePrefetch(env.RABBITMQ_PREFETCH),
    deadLetterExchange: `${exchange}.dlx`,
    deadLetterQueue: `${queue}.dlq`,
    deadLetterRoutingKey: `${routingKey}.dead`,
    spoolDirectory: parseSpoolDirectory(env.QUEUE_DIRECTORY),
    pollIntervalMs: parsePollInterval(env.QUEUE_POLL_INTERVAL_MS),
  };
}

function parseProvider(value: string | undefined): QueueProvider {
  const provider = optional(value)?.toLowerCase() ?? 'memory';

  if (provider !== 'memory' && provider !== 'rabbitmq' && provider !== 'filesystem') {
    throw new Error(`QUEUE_PROVIDER inválido: ${value}. Use "memory", "rabbitmq" ou "filesystem"`);
  }

  return provider;
}

function parsePrefetch(value: string | undefined): number {
  if (!optional(value)) return EMAIL_QUEUE_DEFAULTS.prefetch;

  const prefetch = Number(value);
  if (!Number.isInteger(prefetch) || prefetch <= 0) {
    throw new Error(`RABBITMQ_PREFETCH inválido: ${value}. Use um inteiro positivo`);
  }

  return prefetch;
}

function parseSpoolDirectory(value: string | undefined): string {
  return resolve(optional(value) ?? DEFAULT_SPOOL_DIRECTORY);
}

function parsePollInterval(value: string | undefined): number {
  if (!optional(value)) return EMAIL_QUEUE_DEFAULTS.pollIntervalMs;

  const pollInterval = Number(value);
  if (!Number.isInteger(pollInterval) || pollInterval <= 0) {
    throw new Error(`QUEUE_POLL_INTERVAL_MS inválido: ${value}. Use um inteiro positivo`);
  }

  return pollInterval;
}

function optional(value: string | undefined): string | undefined {
  const trimmed = value?.trim();
  return trimmed ? trimmed : undefined;
}
