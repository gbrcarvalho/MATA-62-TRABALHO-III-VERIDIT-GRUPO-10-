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
- **Validação de Segurança no Webhook**: detalhada na seção abaixo.
- **Alternância Dinâmica de Provider**:
  - Injetar `MercadoPagoPaymentGateway` no `CreditsModule` quando `PAYMENT_PROVIDER=mercadopago`.

### Requisitos / ADRs Relacionadas

- **REQ 06**: Pagamento por Mercado Pago (checkout externo) ou Pix próprio (QR Code/chave via API Mercado Pago).
- **ADR-0008**: Pagamento via plataforma externa e Pix próprio sem armazenar dados de cartão.

---

## Verificação de origem do webhook de pagamento

### Situação atual

- `POST /credits/webhooks/payment` é público (sem `UserIdGuard`) e não valida assinatura, origem nem segredo.
- O handler (`credits.controller.ts`) recebe apenas `{ externalId }` e chama `ConfirmPaymentService.execute`.
- `ConfirmPaymentService` credita o saldo e marca a compra como `PAID` para qualquer `externalId` existente e ainda não pago. A única proteção é a idempotência (`purchase.isPaid()`), que evita crédito duplicado, mas não autentica quem chama.
- O `externalId` não é segredo: é devolvido ao cliente em `POST /credits/purchases`. Logo, quem conhece o ID pode confirmar a compra sem pagar.
- `MERCADOPAGO_WEBHOOK_SECRET` está documentada no README, mas não é lida pelo código.
- O `InMemoryPaymentGateway` não recebe webhook real; `simulateWebhook` existe só para testes.

### Plano de implementação

1. **Guard específico do webhook** (`PaymentWebhookGuard`, em `infra/guards`), aplicado somente à rota de webhook. Não reutilizar o `UserIdGuard`, pois a rota é pública por design.
2. **Verificação HMAC do `x-signature`** com `MERCADOPAGO_WEBHOOK_SECRET`:
   - Extrair `ts` e `v1` do header e montar o manifesto conforme a documentação do Mercado Pago (`id`, `x-request-id` e `ts`).
   - Comparar com `timingSafeEqual`.
   - Rejeitar com `401` quando o header estiver ausente, malformado, fora da janela de tolerância de `ts` ou com assinatura inválida.
3. **Corpo bruto preservado**: habilitar `rawBody: true` no `NestFactory` para validar a assinatura sobre os bytes recebidos.
4. **Consulta de volta ao provedor** (`MercadoPagoPaymentGateway`, com `MERCADOPAGO_ACCESS_TOKEN`): antes de creditar, buscar o pagamento pelo ID e usar o status e o valor retornados pelo provedor, não os do corpo.
5. **Conferência de compra e valor**: o valor pago deve ser igual ao preço do pacote da compra associada; divergência não credita e gera log de erro.
6. **Respostas**:
   - `401` para assinatura ausente ou inválida.
   - `404` para compra inexistente, como hoje.
   - `200` para confirmação ou duplicata já paga.
7. **Modo in-memory**: enquanto `PAYMENT_PROVIDER=inmemory`, aplicar a mesma validação com um segredo compartilhado em header próprio, somente para desenvolvimento. Esse modo é proibido com `NODE_ENV=production`.
8. **Testes**:
   - Unitários: assinatura válida, inválida, ausente, expirada e corpo adulterado.
   - Unitários: valor divergente não credita.
   - E2E: webhook sem assinatura responde `401` e não altera saldo nem compra.
9. **Documentação**: atualizar o README do serviço para remover a afirmação de que a confirmação é segura hoje e documentar o novo fluxo.

### Simulador de pagamento

- Até a integração real, `scripts/payment-simulator.mjs` (`pnpm simulate:payments`, porta 3010) confirma as compras pelo webhook. É um proxy de desenvolvimento e deve ser removido ou desativado quando o provedor real entrar.
- O `externalId` é extraído do formato do mock (`pixKey` ou `checkoutUrl`) e deixa de funcionar com o provedor real.

### Requisitos / ADRs Relacionadas

- **ADR-0008**: confirmação de pagamento por webhook do provedor.
- **REQ 06**: pagamento por Mercado Pago ou Pix.

---

## Validação de dados de faturamento

### Situação atual

- `apps/credits/src/main.ts` usa `ValidationPipe` com `whitelist: true`, mas `CreatePurchaseInputDto` não tem `@ValidateNested()` nem `@Type(() => BillingDataDto)` em `billingData`.
- Os campos de faturamento não são validados: um objeto incompleto é aceito e gravado com campos `undefined`.
- O web já envia os campos completos e validados.

### Próximo passo

- Adicionar `@ValidateNested()` e `@Type(() => BillingDataDto)` em `billingData`, com um teste e2e que recuse um objeto incompleto com `400`.

---

## Operação real da fila de e-mail

### Objetivo

Operar a publicação da confirmação de compra com broker real e resiliência de entrega.

### Situação atual

- A publicação já usa `buildPurchaseConfirmationMessage` (`@veridit/contracts`) e `EmailQueuePublisher` (`@veridit/messaging`).
- O provider é escolhido por `QUEUE_PROVIDER` (`memory`, `rabbitmq` ou `filesystem`); `memory` é apenas dev/testes e não entrega, e `filesystem` é spool local para demo, de consumer único, bloqueado em produção.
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
