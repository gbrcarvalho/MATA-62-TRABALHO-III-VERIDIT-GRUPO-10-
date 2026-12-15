# AGENTS.md — Veridit

Guia para agentes que trabalham neste repositório. Leia este arquivo antes de alterar código. As instruções específicas de cada app (`apps/<app>/AGENTS.md`) também valem e devem ser consultadas.

## 1. Contexto do produto

O Veridit é uma aplicação de **registros online para uso como evidência**: o usuário compra créditos, registra conteúdo da web (captura de tela ou vídeo) e consulta os registros depois. O valor do produto depende de o próprio sistema conseguir provar que os artefatos não foram alterados.

Este repositório é o **Trabalho III**: implementação de 30% do sistema, cobrindo os requisitos da tabela abaixo e a API de recuperação de senha (REQ-02) no Serviço de Contas:

| Requisito | Descrição                                    | Onde está          |
| --------- | -------------------------------------------- | ------------------ |
| REQ-01    | Cadastrar usuário                            | `apps/accounts`    |
| REQ-02    | Recuperar senha (API; gateway/web pendentes) | `apps/accounts`    |
| REQ-03    | Logar no sistema                             | `apps/accounts`    |
| REQ-04    | Sair do sistema                              | `apps/api-gateway` |
| REQ-05    | Comprar créditos                             | `apps/credits`     |
| REQ-06    | Pagar créditos (Mercado Pago ou Pix)         | `apps/credits`     |
| REQ-08    | Iniciar registro                             | `apps/capture`     |
| REQ-09    | Concluir gravação                            | `apps/capture`     |
| REQ-10    | Confirmar gravação por e-mail                | `apps/capture`     |
| REQ-11a   | Concluir captura de tela                     | `apps/capture`     |
| REQ-11b   | Confirmar captura de tela por e-mail         | `apps/capture`     |
| REQ-12    | Listar registros realizados                  | `apps/records`     |
| REQ-13    | Visualizar detalhes dos registros            | `apps/records`     |

O restante (banco real, integração dos créditos e da captura com o web, e a validação de assinatura do webhook de pagamento) está previsto na arquitetura, mas ainda não implementado. A captura está implementada no backend (`apps/capture`), com a biblioteca de integridade em `packages/integrity`.

## 2. Documentação que manda nas decisões

Antes de implementar algo, consulte:

- `README.md` — visão geral, requisitos implementados, status das ADRs e quickstart.
- `docs/adrs/ADR001.md` a `ADR012.md` — decisões arquiteturais aceitas.
- `docs/D1.md` e `docs/D2.md` — decisões sobre tipos de usuário e pacotes de créditos.
- `docs/caracteristicas-gerais.md` — características de qualidade e por que importam.
- `docs/diagrams/` — UML dos serviços e diagramas de fluxo/sequência por requisito.
- `PENDING.md` da raiz (pendências transversais) e de cada serviço (`apps/*/PENDING.md`): backlog, dívidas e desvios. Atualize-os ao concluir ou mudar uma pendência.
- `docs/CONTRIBUTING.md` — padrão de commits (Conventional Commits).

Os PDFs em `docs/` (`components.pdf`, `accounts.pdf`, `capture.pdf`, `credits.pdf`) não são legíveis por todos os modelos; se precisar do conteúdo, peça ao usuário para convertê-los em texto.

## 3. Arquitetura em uma página

Estilo: **arquitetura baseada em serviços** (ADR-0005).

- Poucos serviços de granularidade grossa, um por domínio, implantados de forma independente.
- **Banco relacional único com schema separado por domínio** (ADR-0006). Cada serviço acessa apenas o seu schema.
- **Autenticação centralizada no gateway** (ADR-0007): o Serviço de Contas emite JWT de curta duração; o gateway valida o token localmente com `AuthGuard` (HS256) e revoga o `jti` no logout. No proxy de `records`, o gateway injeta `X-User-Id` a partir do token e descarta qualquer `X-User-Id` enviado pelo cliente.
- **Biblioteca de integridade compartilhada** (ADR-0009): hash, carimbo de tempo e assinatura dos artefatos; o Serviço de Registros usa a mesma biblioteca para verificar.
- **Captura executada no servidor** (ADR-0010), em ambiente isolado, e escalada separadamente (ADR-0003).
- **Créditos**: reservados ao iniciar o registro e debitados somente na conclusão; falha libera a reserva (ADR-0011).
- **Pagamentos** via Mercado Pago ou Pix próprio, com confirmação por webhook (ADR-0008).
- **Serviço de Créditos**: implementa catálogo de pacotes, compras, confirmação de pagamento, saldo e reservas; a infraestrutura atual usa repositórios e gateway de pagamento em memória, com fila compartilhada escolhida por `QUEUE_PROVIDER`. Integração com gateway/web e infraestrutura real ainda pendentes.
- **Notificações** por fila de tarefas, consumida pelo Serviço de Notificações (ADR-0012). O consumidor entrega por SMTP; Contas (reset, com `MAIL_PROVIDER=queue`) e Créditos (confirmação de compra) publicam na fila via `@veridit/messaging`. RabbitMQ é o caminho de produção; `QUEUE_PROVIDER=filesystem` grava em um spool local para demo sem broker.
- **Usuários**: `COMMON` e `LAWYER` na primeira versão; `COMPANY` previsto para depois (D1).
- **Tipos de conta**: registro declarativo em `apps/accounts/src/domain/account-type.ts` (`UserType`: `COMMON = 0`, `LAWYER = 1`). A entrada usa o nome (`"COMMON"`/`"LAWYER"`) e a resposta usa o código numérico; campos específicos ficam em `Account.attributes`, com `oab` como getter de compatibilidade. Para incluir um tipo, atualize o enum, `ACCOUNT_TYPE_DEFINITIONS` e o DTO/controller; entidade, repositório e serviços de aplicação não mudam.
- **Pacotes de créditos**: catálogo configurável, sem nova implantação para novos pacotes (D2).

Serviços e estado atual:

| Serviço                   | Pasta                | Estado                                                                                                                                                                 |
| ------------------------- | -------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Contas                    | `apps/accounts`      | Implementado (REQ-01, 03); REQ-02 com proxy no gateway e páginas no web; bcrypt, política de senha, emite JWT com `name` e não valida token nem faz logout              |
| Registros e Relatórios    | `apps/records`       | Implementado parcialmente (REQ-12, 13); lê o JSON compartilhado com a Captura (desvio da ADR-006)                                                                                                                                 |
| API Gateway               | `apps/api-gateway`   | Implementado (login, cadastro, logout, verificação local de JWT, proxy de records e health)                                                                            |
| Frontend                  | `apps/web`           | Implementado para os requisitos atuais; compra de créditos integrada ao gateway; captura disparada pela página de registros, sem tela própria                                                                                              |
| Captura                   | `apps/capture`       | Implementado (REQ-08, 09, 10, 11a, 11b) no backend, com proxy no gateway; sem páginas no web; motor fake ou Playwright; créditos e registros com desvios documentados |
| Créditos e Pagamentos     | `apps/credits`       | Implementado parcialmente (REQ-05, 06); repositórios e pagamento em memória; publisher compartilhado por `QUEUE_PROVIDER`; com proxy no gateway e páginas de compra no web          |
| Notificações              | `apps/notifications` | Implementado (consumo e envio por SMTP); consumers RabbitMQ/filesystem/memory; producers de Créditos/Contas integrados; broker real e retry pendentes                  |
| Biblioteca de Integridade | `packages/integrity` | Implementado — SHA-256, carimbo de tempo (`TimestampProvider`) e HMAC-SHA256 do manifesto, com portas e adaptadores                                                    |
| Contratos compartilhados  | `packages/contracts` | Implementado — `Message`, `parseMessage`, builders e `escapeHtml`                                                                                                      |
| Mensageria                | `packages/messaging` | Implementado — config, porta, publishers (memory/RabbitMQ/filesystem) e topologia RabbitMQ                                                                             |
| Código compartilhado      | `packages/shared`    | Pasta vazia                                                                                                                                                            |

### Rotas atuais do gateway

| Rota                                     | Acesso                                | Destino                                                 |
| ---------------------------------------- | ------------------------------------- | ------------------------------------------------------- |
| `GET /health`                            | Público                               | Resposta local                                          |
| `POST /auth/login`                       | Público                               | Serviço de Contas                                       |
| `POST /accounts`                         | Público                               | Serviço de Contas                                       |
| `POST /auth/forgot-password`             | Público                               | Serviço de Contas                                       |
| `POST /auth/reset-password`              | Público                               | Serviço de Contas                                       |
| `POST /auth/logout`                      | Protegido por `AuthGuard`             | Revogação local do `jti`                                |
| `GET /records`                           | Protegido por `AuthGuard`             | Serviço de Registros (injeta `X-User-Id`)               |
| `GET /records/:recordId`                 | Protegido por `AuthGuard`             | Serviço de Registros (injeta `X-User-Id`)               |
| `GET /credits/packages`                  | Protegido por `AuthGuard`             | Serviço de Créditos (injeta `X-User-Id`)                |
| `POST /credits/purchases`                | Protegido por `AuthGuard`             | Serviço de Créditos (injeta `X-User-Id`)                |
| `GET /credits/purchases`                 | Protegido por `AuthGuard`             | Serviço de Créditos (injeta `X-User-Id`)                |
| `GET /credits/balance`                   | Protegido por `AuthGuard`             | Serviço de Créditos (injeta `X-User-Id`)                |
| `POST /credits/reservations`             | Protegido por `AuthGuard`             | Serviço de Créditos (injeta `X-User-Id`)                |
| `POST /credits/reservations/:id/commit`  | Protegido por `AuthGuard`             | Serviço de Créditos (injeta `X-User-Id`)                |
| `POST /credits/reservations/:id/release` | Protegido por `AuthGuard`             | Serviço de Créditos (injeta `X-User-Id`)                |
| `POST /credits/webhooks/payment`         | Público (webhook do provedor)         | Serviço de Créditos (sem headers de identidade)         |
| `POST /captures`                         | Protegido por `AuthGuard`             | Serviço de Captura (injeta `X-User-Id/Email/Name`)      |
| `GET /captures/:id`                      | Protegido por `AuthGuard`             | Serviço de Captura (injeta `X-User-Id/Email/Name`)      |
| `POST /captures/:id/complete`            | Protegido por `AuthGuard`             | Serviço de Captura (injeta `X-User-Id/Email/Name`)      |
| `POST /captures/:id/interrupt`           | Protegido por `AuthGuard`             | Serviço de Captura (injeta `X-User-Id/Email/Name`)      |

O gateway não serve o frontend; o Next roda separadamente na porta 3000. Nas rotas protegidas, a identidade vem do token e qualquer `X-User-*` enviado pelo cliente é descartado. O webhook de pagamento é público e ainda não valida assinatura (dívida registrada).

### Rotas atuais do Serviço de Contas

| Rota                         | Acesso  | Resposta                                                          |
| ---------------------------- | ------- | ----------------------------------------------------------------- |
| `POST /accounts`             | Público | `201` com `AccountResponseDto`                                    |
| `POST /auth/login`           | Público | `200` com `AuthResponseDto`                                       |
| `POST /auth/forgot-password` | Público | `202` com mensagem genérica; `400` para e-mail inválido           |
| `POST /auth/reset-password`  | Público | `200` ao trocar; `400` token inválido/expirado; `422` senha fraca |

As rotas de recuperação de senha passam pelo gateway como públicas e têm páginas no frontend.

### Rotas atuais do Serviço de Créditos

| Rota                                     | Acesso                  | Resposta                                                 |
| ---------------------------------------- | ----------------------- | -------------------------------------------------------- |
| `GET /health`                            | Público                 | `200` com `{ status: 'ok' }`                             |
| `GET /credits/packages`                  | `X-User-Id` obrigatório | `200` com pacotes; `401` sem header                      |
| `POST /credits/purchases`                | `X-User-Id` obrigatório | `201` com compra e dados de pagamento; `404`/`400`/`422` |
| `GET /credits/purchases`                 | `X-User-Id` obrigatório | `200` com compras do usuário                             |
| `POST /credits/webhooks/payment`         | Público                 | `200` ao confirmar; `404` para compra inexistente        |
| `GET /credits/balance`                   | `X-User-Id` obrigatório | `200` com saldo disponível/reservado                     |
| `POST /credits/reservations`             | `X-User-Id` obrigatório | `201` com `reservationId`; `422` sem saldo               |
| `POST /credits/reservations/:id/commit`  | `X-User-Id` obrigatório | `200`; `404` reserva inexistente; `409` já liquidada     |
| `POST /credits/reservations/:id/release` | `X-User-Id` obrigatório | `200`; `404` reserva inexistente                         |

O Serviço de Créditos confia no header `X-User-Id`, que o gateway injeta nas rotas protegidas; em produção, o cliente não deve chamá-las diretamente.

### Rotas atuais do Serviço de Notificações

| Rota          | Acesso  | Resposta                     |
| ------------- | ------- | ---------------------------- |
| `GET /health` | Público | `200` com `{ status: 'ok' }` |

O Serviço de Notificações não expõe rotas de envio: as mensagens chegam pela fila (RabbitMQ em produção, spool `filesystem` para demo local, provider `memory` em desenvolvimento/testes). O gateway ainda não faz proxy desse serviço porque não há rota pública a encaminhar.

### Rotas atuais do Serviço de Captura

| Rota                           | Acesso                                                   | Resposta                                                                                                                                     |
| ------------------------------ | -------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------- |
| `GET /health`                  | Público                                                  | `200` com `{ status: 'ok' }`                                                                                                                 |
| `POST /captures`               | `X-User-Id`, `X-User-Email` e `X-User-Name` obrigatórios | `201` (`COMPLETED` para tela, `CAPTURING` para vídeo, `INTERRUPTED` em falha); `422` sem saldo; `502` se Créditos ou Registros indisponíveis |
| `GET /captures/:id`            | `X-User-Id` obrigatório                                  | `200`; `404` para captura de outro usuário                                                                                                   |
| `POST /captures/:id/complete`  | `X-User-Id` obrigatório                                  | `200` (idempotente); `409` se interrompida; `502` se o registro não for gravado (repetível)                                                  |
| `POST /captures/:id/interrupt` | `X-User-Id` obrigatório                                  | `200` (idempotente); `409` se concluída                                                                                                      |

O Serviço de Captura confia nos headers `X-User-*`, que o gateway injeta a partir do token nas rotas protegidas. Não deve ser exposto diretamente, fora do gateway.

## 4. Estrutura do monorepo

```text
.
├── apps/
│   ├── accounts/       # NestJS — cadastro, login, recuperação de senha e emissão de JWT (domain/application/infra)
│   ├── records/        # NestJS — listagem e detalhe de registros
│   ├── api-gateway/    # NestJS — autenticação centralizada, logout e health
│   ├── web/            # Next.js (App Router) — interface
│   ├── capture/        # NestJS — captura de tela e gravação, selagem, créditos e e-mail (ports & adapters)
│   ├── credits/        # NestJS — créditos, pagamentos, saldo e reservas (infraestrutura in-memory)
│   └── notifications/  # NestJS — consumo da fila de e-mail e envio por SMTP (MailDev/Brevo)
├── packages/           # contracts, messaging, integrity (implementados); shared (vazio)
├── database/migrations # vazio (PostgreSQL previsto na ADR-0006)
├── infrastructure/     # rabbitmq (README); docker, nginx previstos
├── docs/               # ADRs, decisões D1/D2, diagramas, contribuição
├── scripts/create-env.cjs
├── pnpm-workspace.yaml
└── package.json
```

## 5. Como rodar

Pré-requisitos: **Node.js LTS 26** e **pnpm 12.18.0**.

```bash
pnpm install
node ./scripts/create-env.cjs   # cria .env vazios na raiz e em apps/accounts (falha se já existirem)
pnpm dev
```

Depois de criar os arquivos, preencha `JWT_SECRET` no `.env` da raiz (mínimo de 32 caracteres); o gateway e o Serviço de Contas leem esse valor. Os `.env` de `apps/accounts` e `apps/credits` são opcionais e servem apenas para sobrescrever variáveis localmente. No Créditos, `CREDITS_SERVICE_PORT` fica no `.env` da raiz porque outros serviços também a leem, enquanto `RESERVATION_TTL_MINUTES` fica no `.env` local de `apps/credits`. Use `env.example` da raiz e `apps/credits/env.example` como referência para as demais variáveis.

Portas padrão:

| Processo                | Porta | Variável                     |
| ----------------------- | ----- | ---------------------------- |
| Web (Next.js)           | 3000  | —                            |
| Serviço de Contas       | 3001  | `ACCOUNTS_SERVICE_PORT`      |
| Serviço de Registros    | 3002  | `RECORDS_SERVICE_PORT`       |
| Serviço de Créditos     | 3003  | `CREDITS_SERVICE_PORT`       |
| Serviço de Notificações | 3004  | `NOTIFICATIONS_SERVICE_PORT` |
| API Gateway             | 3009  | `API_GATEWAY_SERVICE_PORT`   |

Login de demonstração (seed): `joao@example.com` / `000000`.

Atenção: o script raiz `pnpm dev` executa `start:dev` em todos os workspaces, mas **`apps/web` não possui esse script** (ele usa `dev`). Para subir tudo, rode o backend com `pnpm dev` e o frontend em outro terminal com:

```bash
pnpm --filter web dev
```

Outros comandos:

```bash
pnpm build          # build de todos os workspaces
pnpm lint           # oxlint na raiz
pnpm format         # prettier --write
pnpm format:check   # prettier --check

pnpm --filter accounts test
pnpm --filter accounts test:e2e
pnpm --filter records test
pnpm --filter records test:e2e
pnpm --filter credits test
pnpm --filter credits test:e2e
pnpm --filter notifications test
pnpm --filter notifications test:e2e
pnpm --filter notifications test:integration
pnpm --filter @veridit/contracts test
pnpm --filter @veridit/messaging test
pnpm --filter api-gateway test
pnpm --filter api-gateway test:e2e
```

O `test:e2e` do gateway cobre health, login, cadastro, logout/revogação, proxy de records, CORS e indisponibilidade do upstream. O `test:integration` do Serviço de Notificações sobe o `maildev` (devDependency) em processo, envia um e-mail real por SMTP e cobre o round-trip do spool `filesystem`; não depende de Docker nem de serviço externo e não roda em `test`/`test:e2e`.

Para demonstrar a fila: `pnpm --filter notifications mail:dev` sobe o MailDev e [`infrastructure/rabbitmq/README.md`](infrastructure/rabbitmq/README.md) descreve broker, smoke test (`scripts/rabbitmq-smoke.mjs`) e a demo com Créditos/Contas publicando. Para a demo sem broker, use `QUEUE_PROVIDER=filesystem` com um `QUEUE_DIRECTORY` absoluto e igual nos três serviços (passo a passo no [`README` do Notifications](apps/notifications/README.md#filesystem-spool-local)).

Variáveis de ambiente (ver `env.example`):

- `ACCOUNTS_SERVICE_PORT`, `RECORDS_SERVICE_PORT`, `CREDITS_SERVICE_PORT`, `API_GATEWAY_SERVICE_PORT`
- `FRONTEND_URL` (lida pelos serviços Nest para CORS)
- `NEXT_PUBLIC_API_URL` (lida pelo Next; padrão `http://localhost:3009`)
- `JWT_SECRET` (obrigatório no `.env` da raiz; o mesmo valor deve ser usado pelo Serviço de Contas e pelo gateway)
- `JWT_EXPIRATION` (segundos; lida pelo Serviço de Contas; inteiro positivo, padrão 1200)
- `HTTP_TIMEOUT_MS` (timeout das chamadas do gateway aos serviços internos; padrão 5000 ms)
- `CAPTURE_SERVICE_PORT` (porta do Serviço de Captura; padrão 3005), `CAPTURE_ENGINE` (`fake` ou `playwright`), `CAPTURE_STORAGE_DIR`, `CAPTURE_DB_PATH`, `CAPTURE_MAX_DURATION_MINUTES` (padrão 10, menor que `RESERVATION_TTL_MINUTES`), `CAPTURE_RECONCILE_INTERVAL_MINUTES` (padrão 5), `CAPTURE_ALLOW_PRIVATE_URLS` (padrão `false`)
- `RECORDS_DB_PATH` / `RECORDS_SEED_PATH` (registros compartilhados entre Captura, que escreve, e Registros, que lê; ver desvio da ADR-006)
- `INTEGRITY_SIGNING_SECRET` (segredo do HMAC do Serviço de Captura; mínimo 32 caracteres; obrigatório em produção)
- `PLAYWRIGHT_HEADLESS`, `PLAYWRIGHT_TIMEOUT_MS` (motor Playwright do Serviço de Captura)
- `MAIL_PROVIDER` (`console` fora de produção; `brevo` envia direto; `queue` publica na fila; `console` é proibido com `NODE_ENV=production`)
- `BREVO_API_KEY`, `MAIL_FROM_EMAIL`, `MAIL_FROM_NAME` (obrigatórias quando `MAIL_PROVIDER=brevo`)
- `PASSWORD_RESET_URL` (link enviado no e-mail; padrão `http://localhost:3000/reset-password`)
- `RESERVATION_TTL_MINUTES` (minutos até a expiração de uma reserva de crédito; padrão 30; `.env` local de `apps/credits`)
- `NOTIFICATIONS_SERVICE_PORT` (porta do health do Serviço de Notificações; padrão 3004)
- `QUEUE_PROVIDER` (`memory`, `rabbitmq` ou `filesystem`; lida por Créditos, Contas com `MAIL_PROVIDER=queue` e Notificações; padrão `memory`)
- `RABBITMQ_URL` (obrigatória quando `QUEUE_PROVIDER=rabbitmq`)
- `RABBITMQ_EMAIL_EXCHANGE` / `RABBITMQ_EMAIL_QUEUE` / `RABBITMQ_EMAIL_ROUTING_KEY` (exchange/pilha/binding; padrões `veridit.notifications`, `notifications.email`, `email.requested`)
- `QUEUE_DIRECTORY` (spool do provider `filesystem`; padrão `<tmp>/veridit-email-queue`, deve ser absoluto e igual nos três serviços)
- `QUEUE_POLL_INTERVAL_MS` (intervalo de polling do consumer `filesystem`; inteiro positivo, padrão 1000)
- `SMTP_HOST`, `SMTP_PORT`, `SMTP_SECURE`, `SMTP_USER`, `SMTP_PASS` (SMTP do Serviço de Notificações; `SMTP_USER`/`SMTP_PASS` obrigatórias em produção)
- `DB_PROVIDER`, `DATABASE_URL`, `PAYMENT_PROVIDER`, `MERCADOPAGO_ACCESS_TOKEN`, `MERCADOPAGO_WEBHOOK_SECRET` (previstas para etapas futuras; ainda não lidas pelo código do Créditos)

O gateway e o Serviço de Contas leem `JWT_SECRET` do `.env` da raiz e falham no boot se ele estiver ausente ou tiver menos de 32 caracteres. O Serviço de Contas carrega `../../.env` e, opcionalmente, `apps/accounts/.env` (apenas sobrescritas locais), de modo que `JWT_SECRET` não precisa ser duplicado. No Contas, os scripts usam `--env-file=../../.env --env-file=.env` (`nest start ...` em desenvolvimento e `node ... dist/main` em produção). O Serviço de Créditos também carrega `../../.env` e, opcionalmente, `apps/credits/.env`; seus scripts usam `--env-file=../../.env --env-file=.env`, e o `start:prod` usa `--env-file-if-exists=.env` para tolerar a ausência do arquivo local. O Serviço de Notificações segue o mesmo padrão: carrega `../../.env` e, opcionalmente, `apps/notifications/.env` com `--env-file=../../.env --env-file-if-exists=.env`; o `MAIL_FROM_EMAIL`/`MAIL_FROM_NAME` são compartilhados com o Contas. No gateway, os scripts usam `--env-file=../../.env`; o `start:prod` do Serviço de Registros ainda passa `--env-file` depois do script e não carrega o arquivo. O Next carrega o `.env` da raiz em `next.config.ts` com `loadEnvConfig`.

## 6. Gerenciamento de dependências

- **pnpm workspaces** (`pnpm-workspace.yaml`): cada app tem seu próprio `package.json`, `node_modules` e dependências declaradas.
- O lockfile é único (`pnpm-lock.yaml`) e tem um importer por app.
- Adicione dependências sempre com filtro, para não vazar para outros serviços:

```bash
pnpm --filter accounts add <pacote>
pnpm --filter records add -D <pacote>
pnpm --filter credits add <pacote>
pnpm --filter notifications add <pacote>
pnpm --filter notifications add -D <pacote>
pnpm --filter web add <pacote>
```

- A raiz contém apenas ferramentas de desenvolvimento (`prettier`, `oxlint`, `oxlint-tsgolint`). Não coloque dependências de runtime dos serviços na raiz.
- Ainda não há dependências internas entre workspaces. Quando `packages/*` forem criados, use `"workspace:*"`.

## 7. Convenções de código

### Geral

- **ESM em todo o projeto**: imports relativos terminam em `.js` (ex.: `./auth.service.js`).
- Não use `__dirname`; use `import.meta.dirname`.
- Testes usam **Vitest** (`vi.fn()`, não `jest.fn()`).
- Mantenha a lógica de negócio isolada da infraestrutura, como já feito nos serviços atuais: controllers finos, services com regras, repositórios atrás de interfaces e tokens de injeção.
- Não introduza bibliotecas novas sem necessidade; os apps NestJS são novos e têm pacotes first-party (consulte os links em `apps/*/AGENTS.md`).

### Serviços NestJS

- Padrão atual (ver `apps/accounts` e `apps/credits`): `Controller` → serviço de aplicação (`application/`) → porta abstrata (`domain/` ou `domain/ports/`) → implementação (`infra/`). As portas são classes abstratas injetadas pelo próprio tipo, sem `@Inject(Symbol)`. No Créditos, os adaptadores HTTP ficam em `infra/controllers`, `infra/dtos`, `infra/guards` e `infra/filters`.
- DTOs de entrada usam `class-validator` + `class-transformer` com `ValidationPipe` global (`whitelist: true`, `transform: true`).
- Serviços de aplicação lançam erros de domínio; um filtro global mapeia esses erros para HTTP. Exceções do Nest continuam válidas na infraestrutura.
- A aplicação é ESM; mantenha `"type": "module"` e os imports com `.js`.
- Versões: NestJS 12, TypeScript 6, Vitest 4.

### Frontend

- **Next.js 16** com App Router e React 19. Essa versão tem mudanças em relação ao conhecimento comum: leia `node_modules/next/dist/docs/` antes de escrever código.
- Páginas que usam hooks/eventos começam com `'use client'`.
- Chamadas HTTP passam por `apps/web/src/lib/api.ts`, que adiciona `Authorization: Bearer <token>` a partir do `localStorage`.
- O bloco `BEGIN:nextjs-agent-rules` em `apps/web/AGENTS.md` é gerado pelo `next dev`; não o remova.

## 8. Regras de domínio e limites entre serviços

- **Não acesse dados de outro domínio diretamente.** Cada serviço só pode usar o seu schema (ADR-0006). Integrações entre serviços devem passar por HTTP/API ou pela biblioteca compartilhada prevista.
- **O gateway é o ponto de autenticação.** Ele valida o JWT localmente (`HS256`) e mantém a lista de `jti` revogados. Serviços a jusante devem confiar no header `X-User-Id` injetado pelo gateway; nunca aceite `X-User-Id` vindo diretamente do cliente. O gateway já repassa esse header para Registros, Créditos e Captura.
- O Serviço de Contas emite o JWT no login (`POST /auth/login`, resposta `200`) e expõe a recuperação de senha (`POST /auth/forgot-password` e `POST /auth/reset-password`). O logout e a revogação do `jti` estão no gateway; o Contas não possui `/auth/logout`, `/auth/verify`, `AuthGuard` nem `TokenRepository`.
- **Senhas do Contas usam bcrypt** (`BcryptPasswordHasher`) e o cadastro e o reset aplicam a política forte de `domain/password-policy.ts` (8–72 caracteres, maiúscula, minúscula, número e símbolo). Senhas fracas respondem `422` com todos os motivos.
- **Reset de senha**: `forgot` responde igual para e-mail existente ou não; o token é aleatório, guardado apenas como hash SHA-256, expira em 1 hora e é de uso único. Falha do notifier não pode quebrar nem revelar a resposta.
- **Registros são sempre escopados ao usuário**: listagem filtra por `userId`; detalhe de registro de outro usuário responde 404; ausência de `X-User-Id` responde 401.
- **Captura** deve rodar no servidor (ADR-0010), gerar hash/carimbo/assinatura via biblioteca de integridade (ADR-0009) e armazenar de forma imutável.
- **Créditos** não podem ser debitados em caso de falha: reserve no início, debite na conclusão e libere a reserva em falha (ADR-0011). O Serviço de Créditos implementa `POST /credits/reservations`, `commit`, `release` e a expiração automática; `X-User-Id` é obrigatório, mas o serviço não valida JWT.
- **Pagamentos** só liberam saldo após webhook do provedor (ADR-0008). Nunca armazene dados de cartão. A confirmação é idempotente por `providerReference`; o gateway de pagamento atual é in-memory e não valida assinatura de webhook.
- **Notificações** não podem bloquear captura ou pagamento; use fila (ADR-0012). Créditos e Contas publicam `email.requested` via porta `EmailQueuePublisher`; o adaptador é escolhido por `QUEUE_PROVIDER` (`memory`, `rabbitmq` ou `filesystem`). O Serviço de Notificações consome a fila, renderiza o HTML e envia por SMTP; ele não acessa dados de outros domínios porque a mensagem carrega tudo o que precisa.
- Novos tipos de usuário e novos pacotes devem ser dados/configuração, não mudanças estruturais (D1/D2).

## 9. Dívidas técnicas e armadilhas conhecidas

O README registra dívidas em ADR-0001 (segurança), ADR-0006 (banco) e ADR-0007 (autenticação). No código:

- A persistência é **mockada em JSON**: `apps/accounts/database/seed.json`. Registros lê `apps/records/database/records.json` (ou o seed), que a Captura também escreve. O antigo `apps/accounts/accounts.json` não era lido e foi removido.
- O repositório de contas mantém os dados **em memória** após o boot; contas criadas em runtime são perdidas ao reiniciar. Não há escrita no arquivo.
- O `PlaceholderPasswordHasher` foi substituído por `BcryptPasswordHasher`; o seed já usa hashes bcrypt. A senha de demonstração `joao@example.com` / `000000` continua válida como fixture.
- `POST /auth/login` responde **200** (`@HttpCode(200)`).
- A política de senha (`domain/password-policy.ts`) é aplicada no `CreateAccountService` e no `ResetPasswordService`; senhas fracas respondem `422` com todos os motivos.
- `AccountResponseDto` expõe o campo `createAt` (grafia com typo) porque o frontend atual depende desse nome. Não renomeie para `createdAt` sem atualizar o `apps/web`; a correção fica para a etapa de integração web.
- A recuperação de senha está implementada no Contas, com proxy público no gateway e páginas `/forgot-password`/`/reset-password` no web.
- Tokens JWT emitidos antes da inclusão de `name` no payload não têm o claim; a captura recebe `X-User-Name` vazio até o usuário logar de novo.
- O webhook de pagamento (`POST /credits/webhooks/payment`) é público no gateway e não valida assinatura de provedor; a confirmação é idempotente, mas qualquer chamada direta é aceita até essa validação existir.
- Tokens de reset ficam em memória (`InMemoryPasswordResetTokenRepository`): são perdidos no restart e não são compartilhados entre instâncias. Não há rate limiting em `forgot`/`reset` e JWTs emitidos antes da troca continuam válidos até expirarem.
- O `ConsolePasswordResetNotifier` só pode ser usado fora de produção; em produção o boot falha se `MAIL_PROVIDER=console`, e `MAIL_PROVIDER=brevo` exige `BREVO_API_KEY`/`MAIL_FROM_*`. Com `MAIL_PROVIDER=queue`, o `QueuePasswordResetNotifier` publica a mensagem e o Serviço de Notificações entrega por SMTP (ADR-0012); `QUEUE_PROVIDER=memory` e `QUEUE_PROVIDER=filesystem` em produção falham no boot da fila.
- O repositório de registros relê o arquivo a cada consulta, sem cache de boot; a Captura escreve no mesmo arquivo (desvio da ADR-006). Ver `apps/records/PENDING.md`.
- O frontend (`apps/web/src/services/records.ts`) aceita `items` ou `_items` e mapeia `recordId` para `id`. Os demais campos (`startedAt`, `status` numérico) ainda precisam ser conferidos com a tela de registros.
- O gateway valida o JWT localmente e revoga tokens em memória. A lista de revogados é perdida no restart e não é compartilhada entre instâncias; isso é dívida técnica aceita por enquanto.
- O gateway não retenta chamadas com falha. Falhas de conexão com o upstream respondem 503, timeouts respondem 504 e demais erros sem resposta 502; erros com resposta preservam o status original. O timeout é configurável por `HTTP_TIMEOUT_MS` (padrão 5000 ms).
- O Serviço de Contas já foi limpo: não mantém `POST /auth/logout`, `POST /auth/verify`, `AuthGuard` nem repositório de revogação. Ele está organizado em `domain/`, `application/` e `infra/`, com portas abstratas e `class-validator`.
- O `start:prod` do Serviço de Contas usa a ordem correta (`node --env-file=../../.env --env-file=.env dist/main`); o do gateway também (`node --env-file=../../.env dist/main`). `JWT_SECRET` vem do `.env` da raiz; o `.env` de `apps/accounts` só contém sobrescritas locais.
- O Serviço de Créditos usa **repositórios e gateway de pagamento em memória**: compras, saldo e reservas são perdidos no restart. A fila usa o publisher compartilhado escolhido por `QUEUE_PROVIDER` (`memory`/`rabbitmq`/`filesystem`). Não há Prisma/PostgreSQL, RabbitMQ provisionado nem Mercado Pago reais; `DB_PROVIDER`, `PAYMENT_PROVIDER` e `MERCADOPAGO_*` ainda não são lidos.
- O `RabbitMqEmailQueuePublisher` fica em `@veridit/messaging` e é selecionado por `QUEUE_PROVIDER=rabbitmq` em Créditos e Contas; com `memory`, as mensagens não são entregues. O `FilesystemEmailQueuePublisher` usa o mesmo pacote e grava no spool local (`QUEUE_DIRECTORY`) para demo sem broker.
- O gateway já faz proxy das rotas de `credits` e de `captures`; o Serviço de Créditos confia no `X-User-Id` e não valida JWT. O frontend já consome as rotas de compra de créditos e de captura (esta última pelo botão da página de registros, sem tela própria de acompanhamento).
- O webhook de pagamento do Créditos não valida assinatura; a confirmação é idempotente por `providerReference`, mas o gateway in-memory é quem gera `externalId` para testes. O `ConfirmPaymentService` credita o saldo e publica a mensagem de e-mail.
- O scheduler de expiração de reservas roda a cada 5 minutos (`@nestjs/schedule`) e usa `RESERVATION_TTL_MINUTES` do `.env` local de `apps/credits` (padrão 30). `CREDITS_SERVICE_PORT` fica no `.env` da raiz porque outros serviços também a leem.
- O Serviço de Créditos segue o padrão ESM do monorepo: imports relativos com `.js`, build via `pnpm --filter credits build` (`nest build`), e `start:prod` com `--env-file-if-exists=.env` para tolerar a ausência do `.env` local.
- O Serviço de Notificações implementa **consumo e envio**: Contas (com `MAIL_PROVIDER=queue`), Créditos e Captura (na conclusão) publicam na fila. O `MockMessageConsumer` só entrega mensagens dentro do processo (método `deliver`, usado em testes); o `RabbitMQConsumer` depende de broker real; o `FilesystemMessageConsumer` faz polling do spool.
- O `RabbitMQConsumer` declara exchange `topic` durável, fila durável e binding, com `prefetch` configurável, `ack` no sucesso e `nack(msg, false, false)` no erro, enviando a mensagem para a DLQ. Não há retry com backoff, idempotência por `messageId`, reprocessamento automático da DLQ nem reconexão automática.
- O provider `filesystem` é **single-host e single-consumer**: o boot devolve `processing/` para `new/`, então dois Notifications no mesmo `QUEUE_DIRECTORY` poderiam roubar mensagem em voo. Não há retry (falha vai para `failed/`), idempotência (crash entre envio e `done/` pode duplicar) nem retenção de `done/`/`failed/`; `QUEUE_PROVIDER=filesystem` é bloqueado em produção e `QUEUE_DIRECTORY` deve ser absoluto e igual nos três serviços.
- O campo `content` da mensagem é **HTML confiável** e é inserido no layout sem escape. Os produtores devem escapar dados de usuário; os builders e o `parseMessage` ficam em `packages/contracts`.
- Créditos e Contas publicam o contrato `Message` (`{ name, email, subject, content }`) usando os builders de `@veridit/contracts`.
- O teste de integração do Serviço de Notificações usa o `maildev` em processo (`servers.storage.getAll()`), sem Docker nem porta web, e cobre o round-trip do spool `filesystem`. A porta SMTP é `1025` por padrão e configurável por `MAILDEV_SMTP_PORT`; o teste só roda em `pnpm --filter notifications test:integration`.
- O envio real no Brevo ainda não foi validado: o adapter é Nodemailer/SMTP genérico e o `.env` de produção precisa de `SMTP_USER`/`SMTP_PASS`.
- Não há migrations nem banco PostgreSQL. Não há broker RabbitMQ em execução neste ambiente. O armazenamento de artefatos é local, sem WORM real.
- `database/migrations` e `infrastructure` estão vazios; não invente uma stack de infraestrutura sem consultar as ADRs e o usuário.
- **Desvios documentados** (ADRs não alteradas; ver `docs/desvios/README.md`):
  - ADR-0006: a Captura lê e escreve em `apps/records/database/records.json`, e o Registros só lê. Escala limitada a uma instância por host.
  - ADR-0003: o início da captura faz reserva síncrona no Créditos e responde `502` sem persistir quando o Créditos está indisponível.
  - ADR-0011: a conclusão salva o artefato mesmo com o débito pendente (`COMMIT_PENDING`); reconciliação periódica e `UNSETTLED` para revisão manual.
- O Serviço de Captura usa **ports & adapters**: `domain/ports`, `application` e `infra`. Adaptadores são escolhidos no `capture.module.ts` por configuração. Não há `ConfigModule` nem `@nestjs/schedule`: o `.env` é carregado pelo `--env-file` e os schedulers usam `setInterval` com `unref`.
- O motor fake gera PNG 1×1 e MP4 sintético. O Playwright gera WebM (MP4 exigiria ffmpeg) e exige `playwright install chromium`.
- O armazenamento de artefatos é local e write-once (`wx` + `chmod` best-effort). No Windows o `chmod` pode não ter efeito; não é WORM real.
- Os schedulers de expiração (5 min) e de reconciliação de créditos e registros (`CAPTURE_RECONCILE_INTERVAL_MINUTES`) usam um lock de arquivo `captures.lock`. Lock abandonado é assumido após 10 min.
- O estado da captura (`captures.json`) é escrito de forma atômica com mutex em processo. Arquivo corrompido falha com mensagem clara e não é sobrescrito.
- A captura é exposta pelo gateway com `AuthGuard` e headers `X-User-*` injetados a partir do token; ainda não há páginas no web. Os endpoints assumem que esses headers vieram do gateway.
- O Serviço de Captura ainda não tem RFC 3161 nem DLQ/retry próprios: a publicação do e-mail é best-effort e a fila é do `@veridit/messaging`.

## 10. Fluxo para implementar um requisito

1. Localize o requisito nos diagramas (`docs/diagrams/fluxo-req-XX.md` e `sequencia-req-XX.md`) e as ADRs relacionadas.
2. Identifique o serviço dono do domínio. Não implemente regra de um domínio dentro de outro serviço.
3. Modele atrás de interfaces quando houver persistência/integração externa; mantenha a lógica testável.
4. Escreva/atualize testes unitários e e2e com Vitest.
5. Atualize diagramas e documentação se o comportamento ou o contrato mudar.
6. Rode lint, testes e build do workspace afetado.
7. Faça commits pequenos seguindo `docs/CONTRIBUTING.md`.

## 11. Commits

Conventional Commits, mensagens em inglês, imperativo, escopo quando houver módulo identificável, título preferencialmente até 72 caracteres:

```text
feat(auth): implement user authentication
fix(records): filter records before pagination
test(accounts): add login e2e coverage
docs(adr): update authentication decision
```

Um commit por alteração lógica. Não use mensagens genéricas como `update` ou `fixes`.

## 12. O que não fazer

- Não commite `.env` nem segredos.
- Não adicione dependências de runtime na raiz.
- Não acesse o schema de outro serviço.
- Não confie em headers de identidade enviados pelo cliente.
- Não substitua mocks por infraestrutura real sem uma decisão explícita (ADR ou pedido do usuário).
- Não remova ou reescreva os `AGENTS.md` dos apps; eles contêm avisos de versão importantes.
