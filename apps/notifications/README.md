# Serviço de Notificações — Veridit

Serviço do ecossistema Veridit responsável por consumir a fila de e-mail e entregar as mensagens por SMTP. Ele não conhece as regras de contas, créditos ou captura: recebe na mensagem tudo o que precisa para compor e enviar o e-mail.

O envio é assíncrono para que uma falha de e-mail não atrase nem interrompa captura, compra de créditos ou recuperação de senha (ADR-0012). O serviço é implantado de forma independente (ADR-0005) e não acessa o banco de outro domínio (ADR-0006).

> **Escopo atual:** consumo e envio, com contrato e publisher compartilhados e DLQ. Créditos (confirmação de compra), Captura (conclusão) e Contas (reset de senha, com `QUEUE_PROVIDER` diferente de `memory`) já publicam nesta fila. Não há broker provisionado no repositório; para demo local sem broker, `QUEUE_PROVIDER=filesystem` usa um spool em disco. Ver [PENDING.md](PENDING.md).

---

## Arquitetura

O serviço segue **Ports & Adapters (Arquitetura Hexagonal)**:

```
src/
├── domain/
│   ├── message.ts                    # EmailMessage (saída do renderer)
│   └── ports/
│       ├── message-consumer.ts       # Porta de consumo (start/stop/onMessage)
│       ├── email-renderer.ts         # Porta de renderização
│       └── email-sender.ts           # Porta de envio
├── application/
│   └── send-email.service.ts         # Renderiza e envia; propaga erro para ack/nack
├── infra/
│   ├── config/notifications.config.ts
│   ├── consumers/
│   │   ├── mock-message-consumer.ts       # Fila em memória (dev/testes)
│   │   ├── rabbitmq-message-consumer.ts   # RabbitMQ (produção)
│   │   ├── filesystem-message-consumer.ts # Spool local (demo sem broker)
│   │   └── message-consumer.lifecycle.ts  # Inicia/encerra o consumidor
│   ├── renderers/html-email-renderer.ts
│   ├── mail/nodemailer-email-sender.ts
│   └── controllers/health.controller.ts
├── notifications.module.ts           # Wiring e seleção por QUEUE_PROVIDER
├── app.module.ts
└── main.ts
```

### Fluxo

```text
Créditos / Contas -> fila -> MessageConsumer.start(handler)
  -> SendEmailService.execute(Message)
  -> EmailRenderer.render(Message) -> EmailMessage
  -> EmailSender.send(EmailMessage)
  -> Nodemailer -> SMTP (MailDev em testes / Brevo em produção)
```

Quem publica hoje:

| Produtor | Quando publica                                             | Como                                                       |
| -------- | ---------------------------------------------------------- | ---------------------------------------------------------- |
| Créditos | Confirmação de compra no webhook de pagamento              | `buildPurchaseConfirmationMessage` + `EmailQueuePublisher` |
| Contas   | Reset de senha com `QUEUE_PROVIDER` filesystem ou rabbitmq | `buildPasswordResetMessage` + `EmailQueuePublisher`        |
| Captura  | Conclusão de gravação ou captura de tela                   | `buildCaptureCompletedMessage` + `EmailQueuePublisher`     |

`Message` e `parseMessage` vêm de `@veridit/contracts`; a configuração da fila, a topologia, os publishers e os helpers do spool (`ensureSpool`, `claimNext`, `completeSpoolMessage`, `failSpoolMessage`, `requeueProcessing`) vêm de `@veridit/messaging`.

`MessageConsumerLifecycle` implementa `OnApplicationBootstrap` e `OnApplicationShutdown`. Ele inicia o consumidor no boot e o encerra no shutdown, sem acoplar o ciclo de vida do Nest a uma implementação concreta.

---

## Contrato da mensagem

O contrato da fila é genérico:

```ts
type Message = {
  name: string;
  email: string;
  subject: string;
  content: string;
};

type EmailMessage = {
  name: string;
  email: string;
  subject: string;
  html: string;
};
```

- `content` é **HTML confiável** composto pelo produtor interno. O renderer aplica o layout do Veridit e insere o conteúdo **sem escapá-lo**.
- `name`, `email` e `subject` são escapados pelo renderer no layout.
- A mensagem chega como JSON (`Buffer` do `amqplib` ou string) e é validada por `parseMessage` (`@veridit/contracts`). Payload inválido gera `nack` sem requeue e cai na DLQ.
- Os builders (`buildPurchaseConfirmationMessage`, `buildPasswordResetMessage`) também ficam em `@veridit/contracts` e escapam os dados de usuário que entram no HTML.

---

## Execução

Os scripts carregam `../../.env.global.dev` (compartilhado) e depois `.env.local.dev` (privado). Para criar o local, copie `.env.local.dev.example`:

```bash
cp apps/notifications/.env.local.dev.example apps/notifications/.env.local.dev
pnpm --filter notifications start:dev
```

O serviço sobe na porta `3004` por padrão e expõe apenas:

| Rota          | Acesso  | Resposta                     |
| ------------- | ------- | ---------------------------- |
| `GET /health` | Público | `200` com `{ status: 'ok' }` |

Com `QUEUE_PROVIDER=memory` (padrão), o `MockMessageConsumer` é registrado. Ele **não** recebe mensagens de fora do processo: serve para desenvolvimento local e para que os testes entreguem mensagens via `deliver`. Com `filesystem`, o `FilesystemMessageConsumer` passa a consumir um diretório de spool local (ver [Filesystem](#filesystem-spool-local)).

Para demonstração com SMTP local, suba o MailDev (UI em `http://127.0.0.1:1080`):

```bash
pnpm --filter notifications mail:dev
```

---

## Configuração

Variáveis compartilhadas (fila, RabbitMQ, portas e remetente) ficam em `.env.global.dev`, na raiz. As privadas do Notificações (`RABBITMQ_PREFETCH` e `SMTP_*`) ficam em `apps/notifications/.env.local.dev`, com modelo em `.env.local.dev.example`.

| Variável                     | Padrão                      | Arquivo | Observação                                                     |
| ---------------------------- | --------------------------- | ------- | -------------------------------------------------------------- |
| `NOTIFICATIONS_SERVICE_PORT` | `3004`                      | global  | Porta do health                                                |
| `QUEUE_PROVIDER`             | `memory`                    | global  | `memory`, `rabbitmq` ou `filesystem`                           |
| `RABBITMQ_URL`               | —                           | global  | Obrigatória com `rabbitmq`                                     |
| `RABBITMQ_EMAIL_EXCHANGE`    | `veridit.notifications`     | global  | Exchange `topic` durável                                       |
| `RABBITMQ_EMAIL_QUEUE`       | `notifications.email`       | global  | Fila durável                                                   |
| `RABBITMQ_EMAIL_ROUTING_KEY` | `email.requested`           | global  | Binding                                                        |
| `QUEUE_DIRECTORY`            | `<tmp>/veridit-email-queue` | global  | Spool do `filesystem`; use absoluto e igual nos três serviços  |
| `QUEUE_POLL_INTERVAL_MS`     | `1000`                      | global  | Intervalo de polling do `filesystem`, em ms (inteiro positivo) |
| `MAIL_FROM_EMAIL`            | `no-reply@veridit.local`    | global  | Remetente                                                      |
| `MAIL_FROM_NAME`             | `Veridit`                   | global  | Nome do remetente                                              |
| `RABBITMQ_PREFETCH`          | `1`                         | local   | Inteiro positivo                                               |
| `SMTP_HOST`                  | `localhost`                 | local   | MailDev local                                                  |
| `SMTP_PORT`                  | `1025`                      | local   | Brevo: `587`                                                   |
| `SMTP_SECURE`                | `false`                     | local   | `true` para TLS direto                                         |
| `SMTP_USER` / `SMTP_PASS`    | vazios                      | local   | Obrigatórias em produção (Brevo)                               |

Guardas no boot:

- `QUEUE_PROVIDER` inválido falha.
- `QUEUE_PROVIDER=memory` com `NODE_ENV=production` falha (evita descarte silencioso de e-mails).
- `QUEUE_PROVIDER=filesystem` com `NODE_ENV=production` falha (não é multi-host e o spool contém dados pessoais).
- `QUEUE_PROVIDER=rabbitmq` sem `RABBITMQ_URL` falha.
- `QUEUE_POLL_INTERVAL_MS` inválido (não inteiro positivo) falha no boot dos três serviços que carregam a config.
- Em produção, `SMTP_USER` e `SMTP_PASS` são obrigatórios.

### RabbitMQ

O consumidor declara a topologia via `declareEmailQueueTopology` (`@veridit/messaging`): exchange `topic` durável, fila com `x-dead-letter-exchange`/`x-dead-letter-routing-key`, DLX, DLQ e bindings. O `prefetch` vem de `RABBITMQ_PREFETCH` (padrão `1`). Em sucesso faz `ack`; em erro faz `nack(msg, false, false)`, e a mensagem cai em `notifications.email.dlq`.

Configuração de broker local/cloud, demonstração e smoke test estão em [`infrastructure/rabbitmq/README.md`](../../infrastructure/rabbitmq/README.md). **Não há reconexão automática, retry com backoff nem reprocessamento automático da DLQ nesta fase.**

### Filesystem (spool local)

`QUEUE_PROVIDER=filesystem` troca o broker por um diretório compartilhado na mesma máquina — útil para demonstração local sem RabbitMQ. Contas/Créditos gravam o JSON em `new/`; o Serviço de Notificações move para `processing/`, entrega e arquiva em `done/` ou `failed/`:

```text
<QUEUE_DIRECTORY>/
├── new/          # publicado, aguardando consumo
├── processing/   # reivindicado pelo consumer
├── done/         # processado com sucesso
└── failed/       # payload inválido ou falha no envio
```

- A publicação grava um `.tmp-*` e faz `rename` para `new/`; o claim também é um `rename` atômico. O consumer ignora `.tmp-*`.
- A ordem é **FIFO aproximado**: o nome (`timestamp-sequência-uuid`) é ordenado pelo consumer.
- No boot, arquivos órfãos em `processing/` voltam para `new/` (at-least-once). **Use um único consumer por `QUEUE_DIRECTORY`**: com dois processos, o boot de um pode devolver uma mensagem em voo do outro.
- Não há retry: payload inválido ou erro de envio vai para `failed/`. Uma queda entre o envio e o `rename` para `done/` pode duplicar o e-mail.
- `done/` e `failed/` não têm retenção automática; limpe manualmente.
- `QUEUE_DIRECTORY` precisa ser **absoluto e idêntico** em Contas, Créditos e Notificações. No Windows, `os.tmpdir()` pode variar por sessão.

Demo manual (dois terminais, com `QUEUE_PROVIDER=filesystem` também no Contas):

```powershell
$env:QUEUE_DIRECTORY = "C:\temp\veridit-email-queue"
$env:QUEUE_PROVIDER = "filesystem"
```

```bash
pnpm --filter notifications mail:dev
pnpm --filter notifications start:dev
pnpm --filter accounts start:dev

curl -X POST http://localhost:3001/auth/forgot-password \
  -H "Content-Type: application/json" \
  -d '{"email":"joao@example.com"}'
```

A resposta é `202`; o arquivo aparece em `<QUEUE_DIRECTORY>/done/` e o e-mail em `http://127.0.0.1:1080`. Com o Notifications parado, a mensagem fica em `new/` e é entregue quando ele voltar.

---

## Testes

| Script                                         | O que cobre                                                                                                               |
| ---------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------- |
| `pnpm --filter notifications test`             | Unitários (renderer, service, consumers, config, validação)                                                               |
| `pnpm --filter notifications test:e2e`         | `GET /health` e pipeline com `CapturingEmailSender`, sem infraestrutura                                                   |
| `pnpm --filter notifications test:integration` | MailDev em processo, round-trip do spool `filesystem` e, com `RABBITMQ_URL`, publish → consume → ack/DLQ em RabbitMQ real |

Os testes de integração sobem o `maildev` (devDependency) dentro do próprio Vitest, sem Docker e sem porta web. O envio passa pelo `NodemailerEmailSender` real e o teste lê os e-mails de `storage.getAll()`. Se a porta `1025` estiver ocupada, defina `MAILDEV_SMTP_PORT`. O round-trip do `filesystem` (`test/filesystem.integration-spec.ts`) roda no mesmo script, com um diretório temporário por teste.

```bash
pnpm --filter notifications test
pnpm --filter notifications test:e2e
pnpm --filter notifications test:integration
```

> `test` roda apenas `**/*.spec.ts`; `test:e2e` apenas `**/*.e2e-spec.ts`; `test:integration` apenas `**/*.integration-spec.ts`. O teste de integração não roda nos dois primeiros de propósito, pois abre uma porta real.
>
> O suite de RabbitMQ (`test/rabbitmq.integration-spec.ts`) é opt-in: só roda quando `RABBITMQ_URL` está definida, usa nomes únicos por execução e apaga a topologia no final.

---

## Limitações conhecidas

Consulte [PENDING.md](PENDING.md) para a lista de integrações pendentes (RabbitMQ provisionado, limites do provider `filesystem`, retry/idempotência, Brevo real e DLQ reprocessing).
