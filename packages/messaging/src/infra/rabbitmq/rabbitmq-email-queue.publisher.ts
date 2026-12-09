import { randomUUID } from 'node:crypto';
import { connect as amqpConnect, type Channel } from 'amqplib';
import type { Message } from '@veridit/contracts';
import type { EmailQueueConfig } from '../../config/email-queue.config.js';
import { EmailQueuePublisher } from '../../domain/email-queue-publisher.js';
import type { EmailQueueLogger } from '../../logger.js';
import { declareEmailQueueTopology } from './email-queue-topology.js';

type DrainEvent = 'drain' | 'close';

/** Subconjunto do canal usado pelo publisher, para facilitar fakes em testes. */
export type PublisherChannel = Pick<
  Channel,
  'assertExchange' | 'assertQueue' | 'bindQueue' | 'publish' | 'close'
> & {
  once(event: DrainEvent, listener: () => void): unknown;
  removeListener(event: DrainEvent, listener: () => void): unknown;
  on?(event: 'error', listener: (error: Error) => void): unknown;
};

export type PublisherConnection = {
  createChannel(): Promise<PublisherChannel>;
  close(): Promise<void>;
  on?(event: 'error', listener: (error: Error) => void): unknown;
};

export type RabbitMqConnect = (url: string) => Promise<PublisherConnection>;

export type RabbitMqEmailQueuePublisherOptions = {
  connect?: RabbitMqConnect;
  logger?: EmailQueueLogger;
};

type OpenConnection = {
  connection: PublisherConnection;
  channel: PublisherChannel;
};

/**
 * Publica mensagens de e-mail em um broker RabbitMQ (ADR-012). A conexão é
 * aberta no primeiro `publish` e reutilizada; a topologia (incluindo a DLQ) é
 * declarada antes da primeira publicação. `close()` encerra canal e conexão e
 * é seguro chamar mais de uma vez.
 */
export class RabbitMqEmailQueuePublisher extends EmailQueuePublisher {
  private readonly connect: RabbitMqConnect;
  private readonly logger: EmailQueueLogger;
  private pending: Promise<OpenConnection> | null = null;

  constructor(
    private readonly config: EmailQueueConfig,
    options: RabbitMqEmailQueuePublisherOptions = {},
  ) {
    super();

    if (!config.rabbitmqUrl) {
      throw new Error('RABBITMQ_URL é obrigatória para publicar na fila de e-mail');
    }

    this.connect = options.connect ?? ((url) => amqpConnect(url));
    this.logger = options.logger ?? console;
  }

  async publish(message: Message): Promise<void> {
    const channel = await this.channel();

    const buffered = channel.publish(
      this.config.exchange,
      this.config.routingKey,
      Buffer.from(JSON.stringify(message), 'utf8'),
      {
        persistent: true,
        contentType: 'application/json',
        messageId: randomUUID(),
        timestamp: Date.now(),
      },
    );

    if (!buffered) await waitForDrain(channel);
  }

  async close(): Promise<void> {
    const pending = this.pending;
    this.pending = null;
    if (!pending) return;

    try {
      const { connection, channel } = await pending;
      await closeQuietly(channel);
      await closeQuietly(connection);
    } catch {
      // A conexão nem chegou a abrir; não há nada a fechar.
    }
  }

  private async channel(): Promise<PublisherChannel> {
    this.pending ??= this.open().catch((error: unknown) => {
      // Não guarda a falha: a próxima publicação tenta conectar de novo.
      this.pending = null;
      throw error;
    });

    return (await this.pending).channel;
  }

  private async open(): Promise<OpenConnection> {
    const connection = await this.connect(this.requireUrl());

    connection.on?.('error', (error) => {
      this.logger.error?.(`Conexão com o RabbitMQ falhou: ${error.message}`);
    });

    const channel = await connection.createChannel();
    channel.on?.('error', (error) => {
      this.logger.error?.(`Canal do RabbitMQ falhou: ${error.message}`);
    });

    await declareEmailQueueTopology(channel, this.config);

    return { connection, channel };
  }

  private requireUrl(): string {
    const url = this.config.rabbitmqUrl;

    if (!url) throw new Error('RABBITMQ_URL é obrigatória para publicar na fila de e-mail');

    return url;
  }
}

function waitForDrain(channel: PublisherChannel): Promise<void> {
  return new Promise((resolve, reject) => {
    const cleanup = () => {
      channel.removeListener('drain', onDrain);
      channel.removeListener('close', onClose);
    };
    const onDrain = () => {
      cleanup();
      resolve();
    };
    const onClose = () => {
      cleanup();
      reject(new Error('Canal do RabbitMQ fechou antes do drain'));
    };

    channel.once('drain', onDrain);
    channel.once('close', onClose);
  });
}

async function closeQuietly(resource: { close(): Promise<void> }): Promise<void> {
  try {
    await resource.close();
  } catch {
    // Já fechado ou conexão perdida: nada a fazer.
  }
}
