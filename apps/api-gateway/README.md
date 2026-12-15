# API Gateway — Veridit

Ponto de entrada HTTP do Veridit. O gateway centraliza a autenticação, valida o JWT localmente, revoga tokens no logout e encaminha as requisições para os serviços de Contas e Registros.

O frontend não é servido por este serviço; o Next.js roda separadamente na porta `3000`.

## O que já funciona

- Login e cadastro encaminhados ao Serviço de Contas.
- Logout com revogação local do `jti`.
- Validação de JWT HS256 com o mesmo segredo do Serviço de Contas.
- Proxy de recuperação de senha (`/auth/forgot-password` e `/auth/reset-password`).
- Proxy autenticado de `GET /records` e `GET /records/:recordId`.
- Proxy autenticado das rotas de Créditos e webhook público de pagamento.
- Proxy autenticado das rotas de Captura.
- Injeção de `X-User-Id` (e `X-User-Email`/`X-User-Name` na Captura) a partir do token.
- Descarte de qualquer `X-User-Id` enviado pelo cliente.
- Repasse de query params da listagem de registros.
- Mapeamento de erros do upstream para 502, 503 e 504.
- Timeout configurável para chamadas aos serviços internos.
- CORS configurável para o frontend.
- Testes unitários e e2e com Vitest, Supertest e Nock.

## Arquitetura

- **NestJS 12** com ESM.
- **TypeScript 6**.
- **Vitest 4** para testes.
- **Axios** via `@nestjs/axios` para chamadas aos serviços internos.
- Autenticação centralizada no gateway (ADR-0007): o Serviço de Contas emite o token; o gateway valida a assinatura e mantém a lista de tokens revogados.

Fluxo resumido:

```text
Web -> API Gateway -> AuthGuard -> Contas / Registros
```

Nas rotas de registros, o gateway injeta `X-User-Id` com o `sub` do token. O Serviço de Registros deve confiar apenas nesse header, nunca em um valor enviado diretamente pelo cliente.

## Rotas

| Método | Rota                                     | Acesso                        | Destino                                                  |
| ------ | ---------------------------------------- | ----------------------------- | -------------------------------------------------------- |
| `GET`  | `/health`                                | Público                       | Resposta local                                           |
| `POST` | `/auth/login`                            | Público                       | Serviço de Contas — `POST /auth/login`                   |
| `POST` | `/accounts`                              | Público                       | Serviço de Contas — `POST /accounts`                     |
| `POST` | `/auth/forgot-password`                  | Público                       | Serviço de Contas — `POST /auth/forgot-password`         |
| `POST` | `/auth/reset-password`                   | Público                       | Serviço de Contas — `POST /auth/reset-password`          |
| `POST` | `/auth/logout`                           | Protegido por `AuthGuard`     | Revogação local do `jti`                                 |
| `GET`  | `/records`                               | Protegido por `AuthGuard`     | Serviço de Registros — `GET /records`                    |
| `GET`  | `/records/:recordId`                     | Protegido por `AuthGuard`     | Serviço de Registros — `GET /records/:recordId`          |
| `GET`  | `/credits/packages`                      | Protegido por `AuthGuard`     | Serviço de Créditos — `GET /credits/packages`            |
| `POST` | `/credits/purchases`                     | Protegido por `AuthGuard`     | Serviço de Créditos — `POST /credits/purchases`          |
| `GET`  | `/credits/purchases`                     | Protegido por `AuthGuard`     | Serviço de Créditos — `GET /credits/purchases`           |
| `GET`  | `/credits/balance`                       | Protegido por `AuthGuard`     | Serviço de Créditos — `GET /credits/balance`             |
| `POST` | `/credits/reservations`                  | Protegido por `AuthGuard`     | Serviço de Créditos — `POST /credits/reservations`       |
| `POST` | `/credits/reservations/:id/commit`       | Protegido por `AuthGuard`     | Serviço de Créditos — `POST /credits/reservations/:id/commit` |
| `POST` | `/credits/reservations/:id/release`      | Protegido por `AuthGuard`     | Serviço de Créditos — `POST /credits/reservations/:id/release` |
| `POST` | `/credits/webhooks/payment`              | Público (webhook)             | Serviço de Créditos — `POST /credits/webhooks/payment`   |
| `POST` | `/captures`                              | Protegido por `AuthGuard`     | Serviço de Captura — `POST /captures`                    |
| `GET`  | `/captures/:id`                          | Protegido por `AuthGuard`     | Serviço de Captura — `GET /captures/:id`                 |
| `POST` | `/captures/:id/complete`                 | Protegido por `AuthGuard`     | Serviço de Captura — `POST /captures/:id/complete`       |
| `POST` | `/captures/:id/interrupt`                | Protegido por `AuthGuard`     | Serviço de Captura — `POST /captures/:id/interrupt`      |

A listagem de registros repassa os query params recebidos (`page`, `pageSize`, `status` etc.) ao Serviço de Registros.

## Configuração

As variáveis do gateway são carregadas do `.env` da raiz do monorepo. Use `env.example` como referência.

| Variável                   | Padrão                  | Uso                                                         |
| -------------------------- | ----------------------- | ----------------------------------------------------------- |
| `API_GATEWAY_SERVICE_PORT` | `3009`                  | Porta do gateway                                            |
| `ACCOUNTS_SERVICE_PORT`    | `3001`                  | Porta do Serviço de Contas                                  |
| `RECORDS_SERVICE_PORT`     | `3002`                  | Porta do Serviço de Registros                               |
| `CREDITS_SERVICE_PORT`     | `3003`                  | Porta do Serviço de Créditos                                |
| `CAPTURE_SERVICE_PORT`     | `3005`                  | Porta do Serviço de Captura                                 |
| `JWT_SECRET`               | —                       | Segredo compartilhado com o Contas; mínimo de 32 caracteres |
| `HTTP_TIMEOUT_MS`          | `5000`                  | Timeout das chamadas aos upstreams, em milissegundos        |
| `FRONTEND_URL`             | `http://localhost:3000` | Origem permitida no CORS                                    |
| `NEXT_PUBLIC_API_URL`      | `http://localhost:3009` | Lida pelo frontend, não pelo gateway                        |

O gateway falha no boot se `JWT_SECRET` estiver ausente ou tiver menos de 32 caracteres. O mesmo valor deve existir no `.env` da raiz e em `apps/accounts/.env`.

## Como rodar

Pré-requisitos: Node.js LTS 26 e pnpm 12.18.0.

Na raiz do repositório:

```bash
pnpm install
node ./scripts/create-env.cjs
```

Depois de criar os arquivos, preencha `JWT_SECRET` no `.env` da raiz e em `apps/accounts/.env` com o mesmo valor.

Para subir o gateway em modo de desenvolvimento:

```bash
pnpm --filter api-gateway start:dev
```

Para o fluxo completo, os outros serviços precisam estar rodando:

```bash
pnpm --filter accounts start:dev
pnpm --filter records start:dev
```

O gateway fica disponível em `http://localhost:3009`.

Para produção:

```bash
pnpm --filter api-gateway build
pnpm --filter api-gateway start:prod
```

O `start:prod` carrega `.env.global.dev` e `.env.local.dev` via `node --env-file=../../.env.global.dev --env-file=.env.local.dev dist/main`.

## Exemplos

Health:

```bash
curl http://localhost:3009/health
```

Login:

```bash
curl -X POST http://localhost:3009/auth/login \
  -H "Content-Type: application/json" \
  -d '{"email":"joao@example.com","password":"000000"}'
```

Listagem de registros:

```bash
curl "http://localhost:3009/records?page=1&pageSize=10" \
  -H "Authorization: Bearer <accessToken>"
```

Detalhe:

```bash
curl http://localhost:3009/records/record-0000 \
  -H "Authorization: Bearer <accessToken>"
```

Logout:

```bash
curl -X POST http://localhost:3009/auth/logout \
  -H "Authorization: Bearer <accessToken>"
```

## Autenticação e erros

- O header `Authorization` aceita o esquema `Bearer` sem diferenciar maiúsculas/minúsculas.
- O token precisa conter `sub`, `jti`, `exp` e `type` numérico.
- Tokens revogados no logout respondem `401`.
- O cliente não consegue sobrescrever o `X-User-Id` usado no proxy.

Mapeamento de falhas:

| Cenário                                        | Resposta                   |
| ---------------------------------------------- | -------------------------- |
| Erro 4xx/5xx com resposta do upstream          | Status original preservado |
| Conexão recusada, DNS ou upstream indisponível | `503`                      |
| Timeout na chamada ao upstream                 | `504`                      |
| Erro de upstream sem resposta                  | `502`                      |
| Erro inesperado no gateway                     | `500`                      |

## Testes

```bash
# unitários
pnpm --filter api-gateway test

# e2e
pnpm --filter api-gateway test:e2e

# lint
pnpm --filter api-gateway lint

# build
pnpm --filter api-gateway build
```

A suíte e2e usa Supertest e Nock para simular os upstreams, sem depender dos serviços reais. A cobertura inclui health, login, cadastro, recuperação de senha, logout/revogação, proxy de records, créditos (incluindo webhook público), captura, injeção de identidade, header forjado, CORS e indisponibilidade do upstream.

## Estrutura

```text
src/
├── app.config.ts                  # Configuração de CORS
├── main.ts                        # Bootstrap
├── routes.ts                      # URLs dos serviços
├── application/
│   └── logout.service.ts          # Revogação do token
├── domain/
│   └── outbound-ports.ts          # Contratos de token e revogação
└── infra/
    ├── auth/                      # Controller, guard e verificação de JWT
    ├── capture/                   # Proxy de captura
    ├── credits/                   # Proxy de créditos e webhook de pagamento
    ├── records/                   # Proxy de registros
    ├── gateway-exception.filter.ts
    ├── gateway.controller.ts
    └── gateway.module.ts
test/
├── app.e2e-spec.ts
└── upstream-errors.e2e-spec.ts
```

## Limitações e pendências

As pendências completas, com prioridade e próximo passo, estão em [PENDING.md](./PENDING.md).

Resumo:

- Revogação de token em memória, perdida no restart e não compartilhada entre instâncias.
- URLs dos upstreams fixas em `localhost`.
- Sem rate limiting nas rotas de autenticação.
- Health check não verifica as dependências.
- Sem observabilidade distribuída.
- Sem retry nem circuit breaker.
- O Serviço de Registros ainda retorna `_items` e campos diferentes do que o frontend espera.
