# AGENTS.md

## Production data: NestJS Observe

This app's production telemetry - traces, errors, logs and metrics - goes to [NestJS Observe](https://observe.nestjs.com). Until `ObserveModule` is registered in `src/app.module.ts`, nothing is sent: `npx @nestjs/observe link` sets it up in one step - it installs `@nestjs/observe`, wires it into the app, and writes the key pair (`OBSERVE_APP_KEY`, `OBSERVE_APP_SECRET`) to `.env`.

When a task depends on how the app behaves in production - an error users hit, a slow endpoint, a failing job, whether a release made things worse - work from that data, not from the code alone:

- The Observe MCP server answers those questions directly: errors with their traces and logs, slow operations, jobs, and what a release changed (`find_regressions`, `diff_release`). It is included on the Pro plan and above. In Claude Code: `claude mcp add observe --transport http https://observe-api.nestjs.com/mcp`, and the client opens a browser to approve. Other clients: https://www.observe.nestjs.com/documentation/mcp
- Without it, the user can open the request or error in the Observe dashboard and click **Copy agent prompt**, which hands over that page's trace, stack and logs as text.

## Serviço de Contas (REQ-01, REQ-02 e REQ-03)

Guia para agentes que alteram `apps/accounts`. Leia também o `AGENTS.md` da raiz, que define o contexto do produto, as regras entre serviços e as convenções gerais. Este arquivo complementa o raiz e não o substitui.

### 1. Escopo

Dono do domínio de contas e de autenticação emissora:

- cadastro de `COMMON` e `LAWYER` com política forte de senha (REQ-01);
- login com emissão de JWT HS256 (REQ-03);
- recuperação de senha pela API: solicitação e troca com token de uso único (REQ-02; proxy no gateway e páginas no web já existem).

Não implemente aqui:

- validação de token, logout ou revogação de `jti` (ficam no API Gateway, ADR-0007);
- envio direto de e-mail (quem entrega é o Serviço de Notificações, ADR-0012);
- regras de créditos, captura ou registros.

### 2. Documentação que manda

- `README.md` deste serviço: rotas, variáveis, configuração e testes.
- `PENDING.md`: backlog, dívidas aceitas e itens fora de escopo. Atualize-o ao concluir ou mudar uma pendência.
- ADR-0006 (schema por domínio), ADR-0007 (autenticação centralizada), ADR-0012 (fila de tarefas), D1 (tipos de usuário) em `docs/`.
- `docs/diagrams/uml-accounts.md` e os fluxos e sequências de REQ-01, REQ-02 e REQ-03.

### 3. Arquitetura

```
src/
├── domain/          # entidade Account, tipos de conta, política de senha, erros e portas (outbound-ports.ts)
├── application/     # casos de uso (um service por caso de uso)
├── infra/           # controllers, dtos, filters, auth, account, password-reset, security
├── app.config.ts
└── main.ts
```

- Fluxo: `Controller` → service de aplicação → porta (`domain/`) → adaptador (`infra/`).
- Portas são classes abstratas injetadas pelo próprio tipo, sem `@Inject(Symbol)`.
- Controllers ficam finos. Regras de negócio ficam em `domain/` e `application/`.
- Serviços de aplicação lançam erros de domínio (`domain/errors.ts`); o `AccountsExceptionFilter` mapeia para HTTP. Não lance `HttpException` na camada de aplicação.
- O notificador de reset é escolhido em `infra/accounts.module.ts` pelo `QUEUE_PROVIDER`: `memory` usa `ConsolePasswordResetNotifier`; `rabbitmq` e `filesystem` usam `QueuePasswordResetNotifier`. Só o segundo registra `EmailQueuePublisher` e `EmailQueueLifecycle`.
- Tipos de conta são dados: para incluir um tipo, atualize `UserType`, `ACCOUNT_TYPE_DEFINITIONS` (em `domain/account-type.ts`) e o DTO/controller. Entidade, repositório e serviços não mudam.

### 4. Regras de domínio e segurança

- **Senhas**: armazenadas com bcrypt (`BcryptPasswordHasher`) e validadas pela política de `domain/password-policy.ts` (8–72 caracteres, maiúscula, minúscula, número e símbolo). Senha fraca responde `422` com todos os motivos.
- **Unicidade**: e-mail é normalizado (trim e minúsculas) e e-mail ou CPF duplicados respondem `409`. A verificação hoje é local ao repositório JSON.
- **Login**: resposta `200` com `accessToken`, `tokenType`, `expiresIn` e `accountResponseDto`. O JWT leva `sub`, `email`, `type`, `name` e `jti`, e expira em `JWT_EXPIRATION` segundos (padrão 1200).
- **Recuperação de senha**:
  - `forgot-password` responde `202` com mensagem genérica, exista ou não a conta. Falha do notificador não altera a resposta.
  - O token é aleatório, guardado apenas como hash SHA-256, com TTL de 1 hora e uso único.
  - Nova solicitação invalida o token anterior.
  - `reset-password` responde `400` para token inválido ou expirado, sem consumir o token; `422` para senha fraca, também sem consumir o token.
- **Notificação de reset**: nunca revele se o e-mail existe nem o motivo de uma falha de envio. Com `QUEUE_PROVIDER=memory` a mensagem é escrita no log, inclusive o token. Isso é aceitável apenas em desenvolvimento; `memory` é bloqueado em produção pelo `loadEmailQueueConfig`.
- **Identidade**: o Contas não lê `X-User-*` nem valida JWT. Ele só emite tokens.
- **Schema**: o serviço só acessa os próprios dados (`database/seed.json` hoje). Não leia dados de outros domínios.

### 5. Configuração

- `.env.global.dev` (raiz): `JWT_SECRET`, `JWT_EXPIRATION`, `ACCOUNTS_SERVICE_PORT`, `FRONTEND_URL`, `NODE_ENV` e as variáveis de fila (`QUEUE_*`, `RABBITMQ_*`).
- `apps/accounts/.env.local.dev`: somente `PASSWORD_RESET_URL`. O template é `.env.local.dev.example`.
- Os scripts carregam `--env-file=../../.env.global.dev --env-file=.env.local.dev`. Não duplique `JWT_SECRET` no local.
- `JWT_SECRET` precisa de pelo menos 32 caracteres; o boot falha sem ele.

### 6. Convenções

- ESM: imports relativos terminam em `.js`. Use `import.meta.dirname`, nunca `__dirname`.
- DTOs de entrada usam `class-validator` + `class-transformer`, com `ValidationPipe` global (`whitelist: true`, `transform: true`).
- Testes com Vitest (`vi.fn()`). Unitários ficam ao lado do código (`src/**/*.spec.ts`); e2e fica em `test/*.e2e-spec.ts` com `vitest.config.e2e.ts`.
- `AccountResponseDto` expõe `createAt` (grafia com typo) por compatibilidade com o web. Não renomeie sem atualizar `apps/web`.
- Dependências são adicionadas só com `pnpm --filter accounts add <pacote>`.
- Commits em Conventional Commits, inglês, escopo `accounts`, por exemplo `fix(accounts): reject reset tokens after expiry`.

### 7. Fluxo de trabalho

1. Localize o requisito em `docs/diagrams/` e nas ADRs.
2. Escreva ou atualize testes unitários junto da mudança; atualize os e2e quando o contrato HTTP mudar.
3. Rode `pnpm --filter accounts test`, `pnpm --filter accounts test:e2e` e `pnpm --filter accounts build`. Lint: `pnpm --filter accounts lint`.
4. Atualize `README.md` e `PENDING.md` se rotas, variáveis, comportamento ou pendências mudarem.
5. Faça commits pequenos, um por mudança lógica.

### 8. Armadilhas conhecidas

- O `JsonAccountRepository` lê `./database/seed.json` relativo ao diretório de execução. Rode os scripts via `pnpm --filter accounts ...` para que o cwd seja `apps/accounts`.
- Contas criadas em runtime são perdidas ao reiniciar; tokens de reset também (`InMemoryPasswordResetTokenRepository`).
- JWTs emitidos antes da troca de senha continuam válidos até expirarem, e tokens antigos sem o claim `name` respondem com `X-User-Name` vazio na Captura até o próximo login.
- A conta de demonstração `joao@example.com` / `000000` é fixture do seed; não a use como exemplo de senha válida.
- Rate limiting de cadastro, login e recuperação de senha só existe no gateway (10 requisições por minuto por IP, em memória); o Contas não tem limite próprio.
