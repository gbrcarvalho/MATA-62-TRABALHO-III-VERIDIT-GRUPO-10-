# Tarefas Pendentes — Serviço de Créditos e Pagamentos

Este documento lista as tarefas de infraestrutura que ainda não foram implementadas no serviço e que devem ser concluídas em etapas futuras.

---

## Migração para Prisma + PostgreSQL (Schema `creditos`)

### Objetivo

Substituir/estender os repositórios em memória por implementações reais baseadas em **Prisma ORM** e **PostgreSQL**, utilizando o schema isolado `creditos` conforme a **ADR-005** e **ADR-006**.

### Detalhes de Implementação

- **Dependências**:
  - Instalar `prisma` e `@prisma/client`.
- **Schema e Migrations**:
  - Criar `prisma/schema.prisma` configurado para PostgreSQL e schema `creditos`.
  - Modelar as tabelas: `CreditPackage`, `Purchase`, `CreditBalance` e `CreditReservation`.
  - Criar a migration inicial com `npx prisma migrate dev`.
- **Repositórios Concretos (Infraestrutura)**:
  - `PrismaCreditPackageRepository`
  - `PrismaPurchaseRepository`
  - `PrismaCreditBalanceRepository`
  - `PrismaCreditReservationRepository`
- **Alternância Dinâmica de Providers**:
  - Injetar repositórios Prisma no `CreditsModule` quando a variável de ambiente `DB_PROVIDER=postgres` estiver configurada.
  - Manter repositórios em memória como padrão quando `DB_PROVIDER=inmemory` (para dev/testes).

### Requisitos / ADRs Relacionadas

- **ADR-005**: Serviço independente com banco compartilhado e schema `creditos`.
- **ADR-006**: PostgreSQL + Prisma, schema `creditos` isolado sem cruzamento de schemas.

---

## Integração com Mercado Pago Real (Sandbox) — Checkout Externo e Pix Próprio

### Objetivo

Implementar o adaptador de gateway de pagamento real `MercadoPagoPaymentGateway` substituindo o mock em memória (`InMemoryPaymentGateway`), cobrindo o checkout externo e o Pix próprio via API do Mercado Pago conforme a **ADR-0008**.

### Detalhes de Implementação

- **Adaptador de Gateway (`MercadoPagoPaymentGateway`)**:
  - **Checkout Externo (`initiateMercadoPagoCheckout`)**:
    - Fazer requisição à API de Preferências (`POST /checkout/preferences`) enviando dados do pacote e cliente.
    - Retornar a URL de checkout externo (`checkoutUrl`) para redirecionamento do usuário.
  - **Pix Próprio (`initiatePixPayment`)**:
    - Fazer requisição à API de Pagamentos (`POST /v1/payments`) com `payment_method_id: 'pix'`.
    - Retornar o código QR Code Copia e Cola e a chave/imagem Pix dinâmica para renderização direta na plataforma do Veridit.
- **Validação de Segurança no Webhook**:
  - Validar o header `x-signature` enviado pelo Mercado Pago no endpoint `POST /credits/webhooks/payment` usando `MERCADOPAGO_WEBHOOK_SECRET`.
  - Rejeitar payloads não autenticados ou adulterados com status HTTP `401/403`.
- **Alternância Dinâmica de Provider**:
  - Injetar `MercadoPagoPaymentGateway` no `CreditsModule` quando `PAYMENT_PROVIDER=mercadopago`.

### Requisitos / ADRs Relacionadas

- **REQ 06**: Pagamento por Mercado Pago (checkout externo) ou Pix próprio (QR Code/chave via API Mercado Pago).
- **ADR-0008**: Pagamento via plataforma externa e Pix próprio sem armazenar dados de cartão.

---

## Operação real da fila de e-mail

### Objetivo

Operar a publicação da confirmação de compra com broker real e resiliência de entrega.

### Situação atual

- A publicação já usa `buildPurchaseConfirmationMessage` (`@veridit/contracts`) e `EmailQueuePublisher` (`@veridit/messaging`).
- O provider é escolhido por `QUEUE_PROVIDER` (`memory` ou `rabbitmq`); `memory` é apenas dev/testes e não entrega.
- Não há broker provisionado no repositório.
- A falha de publicação é capturada e não desfaz o pagamento, mas a mensagem é perdida.

### Próximos passos

- Provisionar RabbitMQ (CloudAMQP ou local) e configurar `RABBITMQ_URL`/`QUEUE_PROVIDER=rabbitmq`.
- Adicionar retry com backoff e idempotência de entrega (Etapa E).
- Avaliar uma outbox transacional para garantir publicação após o commit da compra/saldo.

### Requisitos / ADRs Relacionadas

- **ADR-0012**: notificações por fila de tarefas.
- **Etapa E**: resiliência da fila (retry, idempotência e reprocessamento de DLQ).

---
