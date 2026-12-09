export type QueueProvider = 'memory' | 'rabbitmq';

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
};

export const EMAIL_QUEUE_DEFAULTS = {
  exchange: 'veridit.notifications',
  queue: 'notifications.email',
  routingKey: 'email.requested',
  prefetch: 1,
} as const;

/**
 * Lê a configuração compartilhada da fila de e-mail. `memory` é o padrão de
 * desenvolvimento/testes; em produção ele é proibido para não descartar
 * mensagens silenciosamente.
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
  };
}

function parseProvider(value: string | undefined): QueueProvider {
  const provider = optional(value)?.toLowerCase() ?? 'memory';

  if (provider !== 'memory' && provider !== 'rabbitmq') {
    throw new Error(`QUEUE_PROVIDER inválido: ${value}. Use "memory" ou "rabbitmq"`);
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

function optional(value: string | undefined): string | undefined {
  const trimmed = value?.trim();
  return trimmed ? trimmed : undefined;
}
