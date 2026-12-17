# `@veridit/messaging`

Infraestrutura compartilhada da fila de e-mail (ADR-0012): configuração, porta de publicação, adaptadores (memória, RabbitMQ e spool em disco) e topologia do RabbitMQ.

O pacote permite que os produtores publiquem sem conhecer o transporte e que o Serviço de Notificações declare a mesma topologia do publisher, sem duplicar nomes de exchange, fila ou DLQ.

## Conteúdo

```text
src/
├── config/
│   └── email-queue.config.ts              # loadEmailQueueConfig + defaults
├── domain/
│   └── email-queue-publisher.ts           # porta abstrata EmailQueuePublisher
├── infra/
│   ├── in-memory-email-queue-publisher.ts # provider memory (não entrega)
│   ├── filesystem/
│   │   ├── email-queue-spool.ts           # helpers do spool (new/processing/done/failed)
│   │   └── filesystem-email-queue.publisher.ts
│   └── rabbitmq/
│       ├── email-queue-topology.ts        # declareEmailQueueTopology
│       └── rabbitmq-email-queue.publisher.ts
├── logger.ts                              # tipo EmailQueueLogger
└── index.ts                               # API pública do pacote
```

## API

| Export                                                                                                           | Descrição                                                                                                     |
| ---------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------- |
| `EmailQueuePublisher`                                                                                            | Porta abstrata com `publish(message)` e `close()`.                                                            |
| `InMemoryEmailQueuePublisher`                                                                                    | Guarda as mensagens no processo. Não entrega nada. Usado em dev e testes.                                     |
| `FilesystemEmailQueuePublisher`                                                                                  | Grava a mensagem em `new/` do spool (`spoolDirectory`). Demo local sem broker.                                |
| `RabbitMqEmailQueuePublisher`                                                                                    | Publica no RabbitMQ com mensagem persistente e `messageId`; declara a topologia antes da primeira publicação. |
| `declareEmailQueueTopology(channel, config)`                                                                     | Declara exchange, fila, DLX/DLQ e bindings de forma idempotente.                                              |
| `loadEmailQueueConfig(env?)`                                                                                     | Lê e valida a configuração da fila.                                                                           |
| `EmailQueueConfig` / `QueueProvider`                                                                             | Tipos da configuração (`memory`, `rabbitmq` ou `filesystem`).                                                 |
| `EMAIL_QUEUE_DEFAULTS`                                                                                           | Nomes padrão de exchange, fila, routing key e prefetch.                                                       |
| `DEFAULT_SPOOL_DIRECTORY`                                                                                        | Diretório padrão do spool (`<tmp>/veridit-email-queue`).                                                      |
| `ensureSpool`, `writeSpoolMessage`, `claimNext`, `completeSpoolMessage`, `failSpoolMessage`, `requeueProcessing` | Operações do spool usadas pelo publisher `filesystem` e pelo consumer do Notificações.                        |
| `EmailQueueLogger`                                                                                               | Interface mínima de log aceita pelos adaptadores.                                                             |

## Configuração

Lida por `loadEmailQueueConfig`, normalmente no boot do serviço:

| Variável                     | Padrão                      | Observação                                                       |
| ---------------------------- | --------------------------- | ---------------------------------------------------------------- |
| `QUEUE_PROVIDER`             | `memory`                    | `memory`, `rabbitmq` ou `filesystem`.                            |
| `RABBITMQ_URL`               | —                           | Obrigatória quando `QUEUE_PROVIDER=rabbitmq`.                    |
| `RABBITMQ_EMAIL_EXCHANGE`    | `veridit.notifications`     | Exchange `topic` durável.                                        |
| `RABBITMQ_EMAIL_QUEUE`       | `notifications.email`       | Fila durável com DLX.                                            |
| `RABBITMQ_EMAIL_ROUTING_KEY` | `email.requested`           | Binding principal.                                               |
| `RABBITMQ_PREFETCH`          | `1`                         | Inteiro positivo.                                                |
| `QUEUE_DIRECTORY`            | `<tmp>/veridit-email-queue` | Spool do `filesystem`. Use caminho absoluto, igual nos serviços. |
| `QUEUE_POLL_INTERVAL_MS`     | `1000`                      | Intervalo de polling do consumer `filesystem`. Inteiro positivo. |

Derivados automaticamente:

- `deadLetterExchange`: `${exchange}.dlx`
- `deadLetterQueue`: `${queue}.dlq`
- `deadLetterRoutingKey`: `${routingKey}.dead`

Guardas no boot:

- `QUEUE_PROVIDER` inválido falha.
- `memory` com `NODE_ENV=production` falha (evita descarte silencioso).
- `filesystem` com `NODE_ENV=production` falha (spool local, com dados pessoais e sem suporte a múltiplos hosts).
- `rabbitmq` sem `RABBITMQ_URL` falha.
- `RABBITMQ_PREFETCH` e `QUEUE_POLL_INTERVAL_MS` precisam ser inteiros positivos.

> `memory` serve só para desenvolvimento e testes: as mensagens ficam no processo e **não são entregues**.

## Uso como produtor

```ts
import { loadEmailQueueConfig, RabbitMqEmailQueuePublisher } from '@veridit/messaging';

const config = loadEmailQueueConfig();
const publisher = new RabbitMqEmailQueuePublisher(config, { logger: console });

await publisher.publish(message);
```

O publisher RabbitMQ:

- abre a conexão e o canal sob demanda e os reutiliza;
- declara a topologia antes da primeira publicação;
- publica JSON persistente (`contentType: application/json`, `messageId`, `timestamp`);
- `close()` é idempotente e seguro no shutdown.

O `FilesystemEmailQueuePublisher` grava um arquivo JSON em `new/` com escrita atômica (`.tmp-*` e `rename`). Os apps que o usam registram um lifecycle (`OnApplicationShutdown`) para chamar `close()` e habilitam `app.enableShutdownHooks()`.

## Uso como consumidor

O consumidor concreto fica em `apps/notifications`, mas reutiliza a topologia, o spool e o contrato:

```ts
import { declareEmailQueueTopology } from '@veridit/messaging';
import { parseMessage } from '@veridit/contracts';

await declareEmailQueueTopology(channel, config);
await channel.prefetch(config.prefetch);
const parsed = parseMessage(message.content);
```

A topologia declara:

- exchange principal `topic` durável;
- fila principal durável com `x-dead-letter-exchange` e `x-dead-letter-routing-key`;
- exchange de dead-letter, DLQ e binding;
- DLQ recebendo mensagens rejeitadas sem requeue.

## Topologia padrão

```text
exchange:    veridit.notifications
queue:       notifications.email
routing:     email.requested
DLX:         veridit.notifications.dlx
DLQ:         notifications.email.dlq
DL routing:  email.requested.dead
```

## Uso no monorepo

Dependência via workspace, sem declarar `amqplib` nos apps:

```json
"@veridit/messaging": "workspace:*"
```

Compile os pacotes antes dos apps:

```bash
pnpm build:packages
```

`pnpm dev` e `pnpm test` na raiz já executam `build:packages`. O projeto é ESM: imports relativos internos terminam em `.js`.

## Testes

```bash
pnpm --filter @veridit/messaging test
```

Os testes cobrem configuração, defaults e guardas, declaração da topologia, publisher RabbitMQ com conexão fake, publisher em memória e o spool `filesystem`.

## Limitações

- Não há retry com backoff, idempotência por `messageId` nem reprocessamento automático da DLQ.
- O `RabbitMQConsumer` não reconecta automaticamente se a conexão cair.
- Não há broker provisionado no repositório; RabbitMQ local ou em nuvem é configurado fora dele.
- O spool `filesystem` é de um único consumer e de uma única máquina (ver `apps/notifications/README.md`).
- `memory` não serve para entrega real e é proibido em produção.
