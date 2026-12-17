# Serviço de Créditos e Pagamentos — Veridit

Serviço do ecossistema Veridit responsável pela gestão do catálogo de pacotes de créditos, fluxo de compra, pagamento (Mercado Pago e Pix), controle de saldo, reserva/débito de créditos para execução de registros e notificação por mensageria.

---

## Arquitetura

O serviço segue o padrão **Ports & Adapters (Arquitetura Hexagonal)**:

```
src/
├── domain/                  # Entidades de negócio, regras, políticas, erros e portas
│   ├── ports/               # Interfaces/classes abstratas dos repositórios e gateways
│   ├── billing-data.type.ts # Tipo com dados de faturamento
│   ├── credit-balance.entity.ts
│   ├── credit-package.entity.ts
│   ├── credit-reservation.entity.ts
│   ├── purchase.entity.ts
│   └── errors.ts            # Exceções de domínio
├── application/             # Casos de Uso (Application Services)
│   ├── list-packages.service.ts
│   ├── create-purchase.service.ts
│   ├── confirm-payment.service.ts
│   ├── get-balance.service.ts
│   ├── list-purchases.service.ts
│   ├── reserve-credit.service.ts
│   ├── commit-reservation.service.ts
│   ├── release-reservation.service.ts
│   └── expire-reservations.service.ts
├── infra/                   # Adaptadores de infraestrutura e camada HTTP
│   ├── controllers/         # CreditsController e HealthController
│   ├── dtos/                # DTOs de entrada e saída
│   ├── filters/             # CreditsExceptionFilter para mapeamento HTTP de erros de domínio
│   ├── guards/              # UserIdGuard para validação do header X-User-Id
│   ├── gateways/            # Adaptadores de Gateway de Pagamento (Mock / suporte a Mercado Pago)
│   ├── queue/               # Fábrica do publisher compartilhado e lifecycle de shutdown
│   ├── repositories/        # Repositórios concretos (In-Memory / suporte a Prisma)
│   └── schedulers/          # Schedulers (Expiração de reservas expiradas - ADR-011)
├── app.module.ts
├── credits.module.ts
└── main.ts
```

---

## Tecnologias Utilizadas

- **Node.js** & **TypeScript**
- **NestJS** (Framework HTTP, Injeção de Dependências e Scheduling)
- **class-validator** & **class-transformer** (Validação de DTOs)
- **Vitest** & **Supertest** (Testes unitários e End-to-End)

---

## Funcionalidades Implementadas

### 1. Catálogo de Pacotes (D2)

- Pacotes de créditos configuráveis como dados (ex: Básico, Médio e Premium).
- Endpoint para listagem de pacotes disponíveis (`GET /credits/packages`).

### 2. Fluxo de Compra e Pagamento (REQ 05, REQ 06, ADR-008)

- Criação de compras associadas ao usuário (`POST /credits/purchases`) com validação completa de dados de faturamento (CPF, CEP, etc.).
- Suporte a dois métodos de pagamento:
  - **Mercado Pago**: checkout externo com link de redirecionamento (simulado: o `InMemoryPaymentGateway` gera o link; a integração real está em `PENDING.md`).
  - **Pix**: geração de QR Code e chave Pix dinâmica (simulada da mesma forma).
- Status da compra: `PENDING`, `PAID`, `CANCELLED`, `EXPIRED`.

### 3. Confirmação de Pagamento via Webhook e Mensageria (ADR-008, ADR-012)

- Recebimento de Webhook de confirmação (`POST /credits/webhooks/payment`).
- Processamento idempotente: garante que pagamentos duplicados não alterem o saldo mais de uma vez.
- **Atenção (pendente):** o webhook é público e ainda não valida a origem. Não há verificação de `x-signature`, de `MERCADOPAGO_WEBHOOK_SECRET` nem consulta ao provedor. Qualquer chamada com um `externalId` existente e não pago credita o saldo. Até a validação ser implementada (ver [`PENDING.md`](./PENDING.md#verificação-de-origem-do-webhook-de-pagamento)), não trate esse endpoint como confiável em produção.
- Crédito automático no saldo do usuário (`CreditBalance`).
- Publicação de e-mail de confirmação na fila (ADR-012), usando `buildPurchaseConfirmationMessage` de `@veridit/contracts` e `EmailQueuePublisher` de `@veridit/messaging`. A mensagem é o contrato `Message` (`name`, `email`, `subject`, `content`).

### 4. Gestão de Saldo e Reservas de Crédito (ADR-011)

- Consulta de saldo disponível e reservado (`GET /credits/balance`).
- **Reserva de crédito** (`POST /credits/reservations`): move 1 crédito de `disponível` para `reservado` ao iniciar um registro.
- **Confirmação/Commit** (`POST /credits/reservations/:id/commit`): debita permanentemente o crédito reservado após conclusão do registro com sucesso.
- **Liberação/Release** (`POST /credits/reservations/:id/release`): restaura o crédito para `disponível` em caso de falha no registro.
- **Expiração Automática**: Scheduler interno responsável por liberar automaticamente reservas expiradas (TTL configurável via `RESERVATION_TTL_MINUTES`).

### 5. Autenticação e Segurança (ADR-007)

- Uso de `X-User-Id` injetado pelo API Gateway para identificação segura do usuário.
- Rejeição com HTTP `401 Unauthorized` em endpoints autenticados quando o header não for informado.

---

## Valores monetários

- A API trabalha em centavos: `totalPrice` e `pricePerCredit` são inteiros em centavos de real.
- A formatação para exibição (`R$`) é responsabilidade do cliente (web), que converte apenas na UI.

## Simulação de pagamento (desenvolvimento)

Enquanto Pix e Mercado Pago reais não estão integrados, `scripts/payment-simulator.mjs` confirma compras pelo mesmo webhook usado pelo provedor:

- `pnpm simulate:payments` (raiz) carrega `.env.global.test`. Não há um script de simulador para o ambiente de desenvolvimento. O `pnpm start:test` sobe o simulador junto com os demais serviços.
- A porta vem de `PAYMENT_SIMULATOR_PORT` (padrão `3010`) e o gateway de `API_GATEWAY_SERVICE_PORT` (padrão `3009`).
- Página de confirmação: `http://localhost:3010/simulador`. Para o web passar por ele, `NEXT_PUBLIC_API_URL=http://localhost:3010` (já definido no `.env.global.test`).
- É um proxy de desenvolvimento: encaminha a API HTTP e também o upgrade WebSocket de `/captures/:id/stream`, por túnel TCP transparente até o gateway. Não deve existir em produção. O `externalId` é extraído do formato do mock (`pixKey` ou `checkoutUrl`).

## Endpoints da API

| Método | Rota                                | Autenticação (`X-User-Id`) | Descrição                                                                                                     |
| ------ | ----------------------------------- | -------------------------- | ------------------------------------------------------------------------------------------------------------- |
| `GET`  | `/health`                           | Não                        | Verificação de saúde da aplicação                                                                             |
| `GET`  | `/credits/packages`                 | Sim                        | Listagem dos pacotes de crédito                                                                               |
| `POST` | `/credits/purchases`                | Sim                        | Criação de compra e geração de cobrança                                                                       |
| `GET`  | `/credits/purchases`                | Sim                        | Histórico de compras do usuário                                                                               |
| `POST` | `/credits/webhooks/payment`         | Não                        | Webhook de confirmação de pagamento pelo provedor (**origem não validada**; ver [`PENDING.md`](./PENDING.md)) |
| `GET`  | `/credits/balance`                  | Sim                        | Consulta de saldo (disponível e reservado)                                                                    |
| `POST` | `/credits/reservations`             | Sim                        | Reserva 1 crédito para início de registro                                                                     |
| `POST` | `/credits/reservations/:id/commit`  | Sim                        | Confirma o débito do crédito reservado                                                                        |
| `POST` | `/credits/reservations/:id/release` | Sim                        | Libera a reserva e devolve o crédito ao saldo                                                                 |

---

## Fila de e-mail (ADR-012)

A confirmação de pagamento publica a mensagem depois de persistir a compra e o saldo:

```text
ConfirmPaymentService
  -> buildPurchaseConfirmationMessage(...)   (@veridit/contracts)
  -> EmailQueuePublisher.publish(Message)    (@veridit/messaging)
       -> memory     (dev/testes; não entrega)
       -> rabbitmq   (exchange veridit.notifications, com DLQ)
       -> filesystem (spool local; demo sem broker)
```

- A escolha do adaptador é feita por `QUEUE_PROVIDER` (`memory`, `rabbitmq` ou `filesystem`).
- O publisher RabbitMQ declara a topologia (exchange, fila, DLX/DLQ e bindings) antes da primeira publicação; o passo a passo de demo e troubleshooting está em [`infrastructure/rabbitmq/README.md`](../../infrastructure/rabbitmq/README.md).
- O publisher `filesystem` grava JSON em `QUEUE_DIRECTORY` (spool compartilhado com Contas e Notificações) e exige um único consumer por diretório; é apenas para demo local e é bloqueado em produção.
- Se a publicação falhar, `ConfirmPaymentService` registra `warn` e o webhook continua respondendo `200`: o pagamento já foi confirmado e não é desfeito.
- `memory` não entrega mensagens e é proibido com `NODE_ENV=production`.
- Retry/backoff e idempotência de entrega ficam para a Etapa E. A entrega atual é best-effort.

---

## Variáveis de Ambiente

Os scripts de execução (`start`, `start:dev`, `start:debug` e `start:prod`) carregam primeiro o `.env.global.dev` da raiz (`../../.env.global.dev`) e depois o `.env.local.dev` de `apps/credits`, de modo que o arquivo local pode sobrescrever valores. `CREDITS_SERVICE_PORT`, a fila e o RabbitMQ ficam no global porque outros serviços também os usam. `RESERVATION_TTL_MINUTES` é exclusiva do Serviço de Créditos e fica no local. Para criar o arquivo local, copie `apps/credits/.env.local.dev.example` para `apps/credits/.env.local.dev`.

| Variável                     | Padrão                      | Descrição                                                                                                |
| ---------------------------- | --------------------------- | -------------------------------------------------------------------------------------------------------- |
| `CREDITS_SERVICE_PORT`       | `3003`                      | Porta em que a aplicação HTTP escuta (global, `.env.global.dev`)                                         |
| `RESERVATION_TTL_MINUTES`    | `30`                        | Tempo de vida em minutos para expiração de reservas de crédito (local, `.env.local.dev`)                 |
| `DB_PROVIDER`                | `inmemory`                  | Provedor de persistência (`inmemory` ou `postgres`); previsto para etapa futura                          |
| `DATABASE_URL`               | —                           | URL de conexão com o PostgreSQL (schema `creditos`); previsto para etapa futura                          |
| `QUEUE_PROVIDER`             | `memory`                    | Provedor de mensageria (`memory`, `rabbitmq` ou `filesystem`); `memory`/`filesystem` não são de produção |
| `RABBITMQ_URL`               | —                           | URL do RabbitMQ (obrigatória quando `QUEUE_PROVIDER=rabbitmq`)                                           |
| `RABBITMQ_EMAIL_EXCHANGE`    | `veridit.notifications`     | Exchange `topic` durável                                                                                 |
| `RABBITMQ_EMAIL_QUEUE`       | `notifications.email`       | Fila durável com DLX                                                                                     |
| `RABBITMQ_EMAIL_ROUTING_KEY` | `email.requested`           | Binding principal                                                                                        |
| `RABBITMQ_PREFETCH`          | `1`                         | Mensagens processadas por vez pelo consumer                                                              |
| `QUEUE_DIRECTORY`            | `<tmp>/veridit-email-queue` | Spool do `filesystem`; use um caminho absoluto e o mesmo em Contas/Créditos/Notificações                 |
| `QUEUE_POLL_INTERVAL_MS`     | `1000`                      | Intervalo de polling do consumer `filesystem`, em ms (inteiro positivo)                                  |
| `PAYMENT_PROVIDER`           | `inmemory`                  | Provedor de pagamento (`inmemory` ou `mercadopago`); previsto para etapa futura                          |
| `MERCADOPAGO_ACCESS_TOKEN`   | —                           | Token de acesso para a API do Mercado Pago; previsto para etapa futura                                   |
| `MERCADOPAGO_WEBHOOK_SECRET` | —                           | Segredo para validação da assinatura do Webhook (`x-signature`); previsto para etapa futura              |

> As variáveis de banco e pagamento ainda não são lidas pelo código atual; o serviço usa implementações em memória para essas duas áreas. As variáveis de fila são lidas no boot.

---

## Como Executar os Testes (na raiz do projeto)

### Executar Testes Unitários

```bash
pnpm --filter credits test
```

### Executar Testes End-to-End (E2E)

```bash
pnpm --filter credits test:e2e
```

Os testes cobrem o caminho de confirmação de pagamento, incluindo a publicação da mensagem e o caso em que o publisher falha sem alterar o `200` nem o saldo.

### Build da Aplicação

```bash
pnpm --filter credits build
```

### Iniciar Aplicação em Modo de Desenvolvimento

```bash
pnpm --filter credits start:dev
```
