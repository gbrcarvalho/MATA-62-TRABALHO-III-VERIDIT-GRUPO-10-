# AGENTS.md — Serviço de Créditos e Pagamentos

Guia para agentes que alteram `apps/credits`. Leia também o `AGENTS.md` da raiz, que define o contexto do produto, as regras entre serviços e as convenções gerais. Este arquivo complementa o raiz e não o substitui.

## 1. Escopo do serviço

Dono do domínio de créditos e pagamentos:

- catálogo de pacotes (D2), configurável como dados;
- compras e geração de cobrança (Mercado Pago ou Pix);
- confirmação de pagamento por webhook, idempotente por `providerReference`;
- saldo (`disponível` e `reservado`);
- reservas (`reserve`, `commit`, `release`) com expiração automática (ADR-011).

Requisitos atendidos: REQ-05 (comprar créditos) e REQ-06 (pagar créditos). Não implemente aqui regras de captura, registros, contas ou notificações.

## 2. Documentação que manda

- `README.md` deste serviço: rotas, variáveis e funcionalidades.
- `PENDING.md`: tarefas abertas (Prisma/PostgreSQL, Mercado Pago real, verificação do webhook, operação da fila). Atualize-o ao concluir ou mudar uma pendência.
- ADR-005, ADR-006, ADR-008, ADR-011, ADR-012 e D2 em `docs/`.
- `docs/diagrams/` para os fluxos de REQ-05 e REQ-06.

## 3. Arquitetura

Ports & Adapters:

```
src/
├── domain/        # entidades, regras, erros e portas (ports/)
├── application/   # casos de uso (um service por caso de uso)
├── infra/         # controllers, dtos, guards, filters, gateways, queue, repositories, schedulers
├── app.module.ts
├── credits.module.ts
└── main.ts
```

- Fluxo: `Controller` → service de aplicação → porta (`domain/ports`) → adaptador (`infra`).
- Portas são classes abstratas injetadas pelo próprio tipo, sem `@Inject(Symbol)`.
- Controllers ficam finos. Regras de negócio ficam em `domain/` e `application/`.
- Serviços de aplicação lançam erros de domínio (`domain/errors.ts`); o `CreditsExceptionFilter` mapeia para HTTP. Não lance `HttpException` na camada de aplicação.
- Novos repositórios ou gateways entram como adaptadores em `infra/` atrás da porta existente, escolhidos por configuração no `CreditsModule`.

## 4. Convenções

- ESM: imports relativos terminam em `.js`. Não use `__dirname`; use `import.meta.dirname`.
- DTOs de entrada usam `class-validator` + `class-transformer`. O `ValidationPipe` global usa `whitelist: true` e `transform: true`.
- Testes com Vitest (`vi.fn()`). Unitários ficam ao lado do código (`*.spec.ts`); e2e usa `test:e2e`.
- Build: `pnpm --filter credits build`. Lint na raiz: `pnpm lint`.
- Dependências são adicionadas só com `pnpm --filter credits add <pacote>`.
- Commits seguem Conventional Commits em inglês, com escopo `credits`, por exemplo `feat(credits): verify payment webhook signature`.

## 5. Regras de domínio e segurança

- **Identidade**: `X-User-Id` vem do API Gateway. Nunca aceite esse header vindo diretamente do cliente. Rotas autenticadas exigem o header e respondem `401` sem ele (`UserIdGuard`).
- **Webhook público**: `POST /credits/webhooks/payment` não tem `X-User-Id`. Hoje não há validação de origem; enquanto isso não for implementado (ver `PENDING.md`), não trate o webhook como confiável em produção. Nunca credite com base apenas no `externalId` do corpo.
- **Pagamento**: saldo só é liberado após confirmação do provedor (ADR-008). Confirmação é idempotente: compra já paga não credita de novo.
- **Reserva**: crédito é reservado ao iniciar o registro, debitado somente no `commit` e devolvido no `release` ou na expiração (ADR-011). `commit` de reserva já liquidada responde `409`.
- **Dados de cartão**: nunca armazene dados de cartão ou credenciais de pagamento.
- **E-mail**: a publicação da confirmação é best-effort e não desfaz o pagamento. Use `buildPurchaseConfirmationMessage` (`@veridit/contracts`) e `EmailQueuePublisher` (`@veridit/messaging`). Não envie HTML com dados de usuário sem escape.
- **Schema**: o serviço só acessa o schema `creditos` (ADR-006). Não leia tabelas de outros domínios.
- **Configuração**: variáveis compartilhadas (porta, fila e RabbitMQ) ficam em `.env.global.dev`; `RESERVATION_TTL_MINUTES` fica em `apps/credits/.env.local.dev`, com modelo em `.env.local.dev.example`. `QUEUE_PROVIDER=memory` e `filesystem` são proibidos com `NODE_ENV=production`. `DB_PROVIDER`, `PAYMENT_PROVIDER` e `MERCADOPAGO_*` ainda não são lidos pelo código; não assuma que estão ativos.

## 6. Limitações atuais

- Repositórios e gateway de pagamento são em memória: compras, saldo e reservas somem no restart.
- Não há Prisma/PostgreSQL nem Mercado Pago real (ver `PENDING.md`).
- O gateway faz proxy das rotas de créditos e injeta `X-User-Id` a partir do token; o webhook de pagamento é público no gateway e não valida assinatura.
- Retry e idempotência de entrega de e-mail ficam para a Etapa E.

## 7. Fluxo de trabalho

1. Localize o requisito em `docs/diagrams/` e nas ADRs.
2. Escreva ou atualize testes unitários e e2e antes ou junto com a mudança.
3. Rode `pnpm --filter credits test`, `test:e2e` e `build`.
4. Atualize `README.md` e `PENDING.md` se o comportamento, as rotas ou as pendências mudarem.
5. Faça commits pequenos, um por mudança lógica.
