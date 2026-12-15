# AGENTS.md

## NestJS

This app's version of NestJS is likely newer than what you know. https://docs.nestjs.com/llms.txt indexes its documentation, with a markdown page per chapter.

Nest has first-party packages for these, so check them before adding another library or writing your own:

- Databases: [`@nestjs/typeorm`](https://docs.nestjs.com/data/typeorm.md), [`@nestjs/drizzle`](https://docs.nestjs.com/data/drizzle.md), [`@nestjs/mongoose`](https://docs.nestjs.com/data/mongodb.md), [`@nestjs/sequelize`](https://docs.nestjs.com/data/sequelize.md).
- OpenAPI: [`@nestjs/swagger`](https://docs.nestjs.com/openapi/introduction.md). GraphQL: [`@nestjs/graphql`](https://docs.nestjs.com/graphql/quick-start.md). WebSockets: [`@nestjs/websockets`](https://docs.nestjs.com/websockets/gateways.md). Microservices: [`@nestjs/microservices`](https://docs.nestjs.com/microservices/basics.md).
- Sign-in: [`@nestjs/authentication`](https://docs.nestjs.com/security/authentication.md). Permissions: [`@nestjs/authorization`](https://docs.nestjs.com/security/authorization.md). Rate limiting: [`@nestjs/throttler`](https://docs.nestjs.com/security/rate-limiting.md).
- Configuration: [`@nestjs/config`](https://docs.nestjs.com/application/configuration.md). Caching: [`@nestjs/cache-manager`](https://docs.nestjs.com/data/caching.md). Health checks: [`@nestjs/terminus`](https://docs.nestjs.com/reliability/terminus.md). Events inside the app: [`@nestjs/event-emitter`](https://docs.nestjs.com/application/events.md).
- Email: [`@nestjs/mail`](https://docs.nestjs.com/application/mail.md). Files, S3 included: [`@nestjs/storage`](https://docs.nestjs.com/application/file-storage.md). Translations: [`@nestjs/i18n`](https://docs.nestjs.com/application/i18n.md).
- Retries, timeouts and circuit breakers: [`@nestjs/resilience`](https://docs.nestjs.com/reliability/resilience.md).
- Idempotency keys: [`@nestjs/idempotency`](https://docs.nestjs.com/reliability/idempotency.md). Transactional outbox: [`@nestjs/outbox`](https://docs.nestjs.com/reliability/outbox.md). Sending and receiving webhooks: [`@nestjs/webhooks`](https://docs.nestjs.com/http/webhooks.md).
- Queues: [`@nestjs/bullmq`](https://docs.nestjs.com/application/queues.md). Scheduled jobs: [`@nestjs/schedule`](https://docs.nestjs.com/application/task-scheduling.md).
- Running a scheduled job on one instance, and locks: [`@nestjs/locks`](https://docs.nestjs.com/reliability/locks.md). Processes that take days: [`@nestjs/workflows`](https://docs.nestjs.com/reliability/workflows.md).
- Language models, tools and agents: [`@nestjs/ai`](https://docs.nestjs.com/ai/overview.md). MCP servers: [`@nestjs/mcp`](https://docs.nestjs.com/mcp/overview.md).

Validation works with Zod, Valibot, ArkType or any other Standard Schema library, with no classes or decorator metadata: `StandardSchemaValidationPipe` with `@Body({ schema })` or `@Param('id', { schema })` (https://docs.nestjs.com/application/validation.md). `class-validator` still works, through `ValidationPipe`.

`NodeAdapter` from `@nestjs/platform-node` is the fastest HTTP adapter, ahead of Fastify (https://docs.nestjs.com/http/performance.md).

Nest's packages are ESM only, and this project is ESM too: relative imports end in `.js`, `__dirname` doesn't exist (use `import.meta.dirname`), and tests run on Vitest, so mocks are `vi.fn()`, not `jest.fn()`.

## Production data: NestJS Observe

This app's production telemetry - traces, errors, logs and metrics - goes to [NestJS Observe](https://observe.nestjs.com). Until `ObserveModule` is registered in `src/app.module.ts`, nothing is sent: `npx @nestjs/observe link` sets it up in one step - it installs `@nestjs/observe`, wires it into the app, and writes the key pair (`OBSERVE_APP_KEY`, `OBSERVE_APP_SECRET`) to `.env`.

When a task depends on how the app behaves in production - an error users hit, a slow endpoint, a failing job, whether a release made things worse - work from that data, not from the code alone:

- The Observe MCP server answers those questions directly: errors with their traces and logs, slow operations, jobs, and what a release changed (`find_regressions`, `diff_release`). It is included on the Pro plan and above. In Claude Code: `claude mcp add observe --transport http https://observe-api.nestjs.com/mcp`, and the client opens a browser to approve. Other clients: https://www.observe.nestjs.com/documentation/mcp
- Without it, the user can open the request or error in the Observe dashboard and click **Copy agent prompt**, which hands over that page's trace, stack and logs as text.

## Serviço de Registros (REQ-12 e REQ-13)

Este app implementa **somente leitura** de registros:

- **REQ-12**: `GET /records` lista registros do usuário.
- **REQ-13**: `GET /records/:recordId` devolve o detalhe de um registro do usuário.

Este app não grava registros. Quem escreve é o Serviço de Captura, no mesmo arquivo JSON (desvio da ADR-006, ver `docs/desvios/DESVIO-ADR006-registros-compartilhado.md`). Não há criação de registros, integridade nem produtores de eventos aqui. Consulte `README.md` para o estado atual e `PENDING.md` para as dívidas.

### Estrutura e fluxo

```text
RecordsController -> ListRecordsService / GetRecordDetailService
                  -> RecordsRepository (porta abstrata)
                  -> JsonRecordsRepository (relê o JSON a cada consulta)
```

- `src/domain/`: enums `RecordStatus`/`DataType`, tipo `EvidenceRecord`, `ListRecordsQuery`, `Page<T>`, erros de domínio e a porta `RecordsRepository`.
- `src/domain/ports/records.repository.ts`: porta abstrata, usada como token de injeção (sem `Symbol`/`@Inject`).
- `src/application/list-records.service.ts`: caso de uso de listagem; delega à porta.
- `src/application/get-record-detail.service.ts`: caso de uso de detalhe; lança `RecordNotFound` quando não encontra.
- `src/infra/controllers/records.controller.ts`: rotas, header `X-User-Id`, parsing da query e mapeamento para DTOs.
- `src/infra/dtos/`: DTOs de resposta, envelope paginado e `parse-list-records-query.ts`.
- `src/infra/filters/records-exception.filter.ts`: traduz erros de domínio para `404`/`400`/`503`.
- `src/infra/repositories/json-records.repository.ts`: implementa a porta; relê o arquivo de registros a cada consulta.
- `src/records.module.ts`: wiring dos controllers, services e adapter; `app.module.ts` apenas importa esse módulo.

### Contratos e regras

- O serviço **não valida JWT**. Ele confia no header `X-User-Id` injetado pelo API Gateway (ADR-007); sem o header responde `401`.
- A listagem sempre filtra por `userId` e, se `status` for informado, também por status **antes** de paginar.
- A ordenação é por `startedAt` decrescente; `total` é a quantidade filtrada.
- `status` na query usa nomes (`IN_PROGRESS`, `COMPLETED`, `FAILED`); na resposta é o código numérico (`0`, `1`, `2`). Cuidado: `IN_PROGRESS` é `0`, então nunca use `if (status)` para decidir se o filtro existe — use `status !== undefined`.
- `page` é obrigatório e precisa ser numérico; caso contrário, o parser lança `InvalidRecordsQuery` e o filtro responde `400`.
- Detalhe de registro inexistente ou de outro usuário responde `404`: o repositório retorna `undefined`, o `GetRecordDetailService` lança `RecordNotFound` e o filtro traduz para HTTP.
- `finishedAt` ausente é serializado como string vazia (`''`).
- `dataType` no seed usa nomes (`IMAGE`/`VIDEO`), embora o enum TypeScript seja numérico. Não assuma que o seed segue o tipo em runtime.

### Dados

- O `JsonRecordsRepository` relê o arquivo a cada consulta, sem cache de boot. Ordem de leitura: `RECORDS_DB_PATH` (padrão `./database/records.json`) e, se ele não existir, `RECORDS_SEED_PATH` (padrão `./database/seed.json`). Leitura com retry em `EPERM`/`EBUSY`; falha persistente ou JSON inválido responde `503`.
- O caminho é relativo ao diretório de execução. Rode os scripts via `pnpm --filter records ...` para que o cwd seja `apps/records`.
- O usuário de demonstração do seed é `25e74d09-a55e-4ac1-b12d-3e55ef92b034`.

### Testes

- `pnpm --filter records test` roda os testes unitários (`src/**/*.spec.ts`): services, parser e filtro.
- `test/list-records.e2e-spec.ts` cobre REQ-12.
- `test/record-detail.e2e-spec.ts` cobre REQ-13.
- `test/support/fake-records.repository.ts` implementa a porta e permite cenários determinísticos via `overrideProvider(RecordsRepository)`.
- Comandos: `pnpm --filter records test`, `pnpm --filter records test:e2e`, `pnpm --filter records lint`, `pnpm --filter records build`.

### Diagramas e documentação

Mantenha alinhados ao código:

- `docs/diagrams/fluxo-req-12.md`
- `docs/diagrams/sequencia-req-12.md`
- `docs/diagrams/fluxo-req-13.md`
- `docs/diagrams/sequencia-req-13.md`
- `docs/diagrams/uml-records.md`

Ao alterar contratos, filtros, paginação ou erros, atualize `README.md`, `PENDING.md` e os diagramas correspondentes.

### Armadilhas conhecidas

- Os scripts carregam `../../.env.global.dev` e `.env.local.dev`, com `start:prod` no formato `node --env-file=... dist/main`.
- A validação de query não rejeita `page=0`, páginas negativas ou `pageSize` negativo.
- O serviço não deve ser exposto diretamente: qualquer cliente poderia falsificar `X-User-Id`.
- O arquivo de registros não é validado no boot; JSON inválido responde `503` em cada consulta até ser corrigido.
