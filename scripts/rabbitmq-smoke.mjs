#!/usr/bin/env node
/**
 * Publica uma mensagem de e-mail de exemplo na fila da ADR-012 para validar a
 * topologia contra um RabbitMQ real (CloudAMQP ou local).
 *
 * Uso:
 *   pnpm build:packages
 *   node --env-file=.env.global.dev scripts/rabbitmq-smoke.mjs [--to=email] [--invalid]
 *
 * Requer QUEUE_PROVIDER=rabbitmq e RABBITMQ_URL no ambiente/.env.
 * Use --invalid para publicar um payload incompleto e conferir a DLQ depois
 * que o Serviço de Notificações rejeitar a mensagem.
 */

import { randomUUID } from 'node:crypto';
import { buildPurchaseConfirmationMessage } from '../packages/contracts/dist/index.js';
import {
  loadEmailQueueConfig,
  RabbitMqEmailQueuePublisher,
} from '../packages/messaging/dist/index.js';

const args = process.argv.slice(2);
const invalid = args.includes('--invalid');
const to = readOption('--to') ?? process.env.SMOKE_TO_EMAIL ?? 'joao@example.com';

async function main() {
  if (args.includes('--help') || args.includes('-h')) {
    printUsage();
    return;
  }

  const config = loadEmailQueueConfig();

  if (config.provider !== 'rabbitmq' || !config.rabbitmqUrl) {
    throw new Error(
      'Este script exige QUEUE_PROVIDER=rabbitmq e RABBITMQ_URL.\n' +
        'Copie a URL do CloudAMQP (amqps://...) para o .env da raiz e rode de novo.',
    );
  }

  const message = invalid
    ? { subject: 'Payload inválido de smoke', generatedAt: new Date().toISOString() }
    : buildPurchaseConfirmationMessage({
        name: 'João Silva',
        email: to,
        packageName: 'Pacote Essencial',
        creditAmount: 100,
        purchaseId: `smoke-${randomUUID()}`,
      });

  const publisher = new RabbitMqEmailQueuePublisher(config);

  try {
    await publisher.publish(message);
    printPublished(config, message);
  } finally {
    await publisher.close();
  }
}

function printPublished(config, message) {
  console.log('Mensagem publicada na fila de e-mail.');
  console.log(`  exchange : ${config.exchange}`);
  console.log(`  routing  : ${config.routingKey}`);
  console.log(`  fila     : ${config.queue}`);
  console.log(`  DLQ      : ${config.deadLetterQueue}`);

  if (invalid) {
    console.log('  payload  : inválido de propósito');
    console.log(
      '  A DLQ só recebe a mensagem depois que o consumer rejeitá-la (nack sem requeue).',
    );
  } else {
    console.log(`  assunto  : ${message.subject}`);
    console.log(`  destino  : ${message.email}`);
  }
}

function printUsage() {
  console.log(`Uso: node --env-file=.env.global.dev scripts/rabbitmq-smoke.mjs [opções]

Opções:
  --to=<email>   Destinatário da mensagem de exemplo (padrão: ${to})
  --invalid      Publica um payload inválido para exercitar a DLQ
  -h, --help     Mostra esta ajuda

Requer QUEUE_PROVIDER=rabbitmq e RABBITMQ_URL definidos no .env da raiz.`);
}

function readOption(name) {
  const prefix = `${name}=`;
  const arg = args.find((value) => value.startsWith(prefix));

  return arg ? arg.slice(prefix.length) : undefined;
}

main().catch((error) => {
  const message = error instanceof Error ? error.message : String(error);
  console.error(`[rabbitmq-smoke] ${message}`);
  process.exitCode = 1;
});
