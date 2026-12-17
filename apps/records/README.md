# Serviço de Registros — Veridit

Serviço do ecossistema Veridit responsável por **listar os registros realizados pelo usuário** (REQ-12) e **disponibilizar os detalhes de um registro** (REQ-13). O serviço é somente de leitura: não grava registros, não executa captura e não produz artefatos de integridade. Quem grava os registros é o Serviço de Captura, no mesmo arquivo JSON (desvio da ADR-006).

> **Escopo atual:** listagem e detalhe sobre um arquivo JSON lido a cada consulta, sem banco PostgreSQL nesta entrega. Ver [PENDING.md](PENDING.md).

---

## Arquitetura

O app segue **Ports & Adapters**, com o domínio isolado de Nest e HTTP:

```text
src/
├── domain/
│   ├── data-type.ts
│   ├── evidence-record.ts
│   ├── list-records.query.ts
│   ├── page.ts
│   ├── record-status.ts
│   ├── errors.ts
│   └── ports/
│       └── records.repository.ts   # Porta abstrata
├── application/
│   ├── list-records.service.ts
│   └── get-record-detail.service.ts
├── infra/
│   ├── controllers/
│   │   └── records.controller.ts
│   ├── dtos/
│   │   ├── parse-list-records-query.ts
│   │   ├── paginated-records.dto.ts
│   │   ├── record-list-item.dto.ts
│   │   └── record-detail.dto.ts
│   ├── filters/
│   │   └── records-exception.filter.ts
│   └── repositories/
│       └── json-records.repository.ts
├── records.module.ts
├── app.module.ts
└── main.ts

database/records.json               # Registros compartilhados com a Captura (lidos a cada consulta)
database/seed.json                  # Seed de fallback quando records.json não existe
test/                               # Testes e2e (Vitest + Supertest)
```

Fluxo de uma requisição:

```text
HTTP -> RecordsController
      -> ListRecordsService / GetRecordDetailService
      -> RecordsRepository (porta abstrata)
      -> JsonRecordsRepository (relê records.json, ou o seed, a cada consulta)
```

O `RecordsController` valida o header `X-User-Id`, converte a query HTTP e mapeia as entidades para DTOs. Os application services dependem apenas da porta `RecordsRepository`; o `JsonRecordsRepository` implementa a porta e concentra filtro, ordenação e paginação. Erros de domínio (`RecordNotFound`, `InvalidRecordsQuery`) são traduzidos para HTTP pelo `RecordsExceptionFilter`. O serviço **não valida JWT** — ele confia no `X-User-Id` injetado pelo API Gateway (ADR-007).

---

## Requisitos atendidos

### REQ-12 — Listar registros

`GET /records` lista apenas os registros do usuário identificado pelo header `X-User-Id`.

- `page` é obrigatório e precisa ser numérico.
- `pageSize` é opcional; o padrão é `10`.
- `status` é opcional e aceita os nomes `IN_PROGRESS`, `COMPLETED` ou `FAILED`.
- O repositório filtra por usuário e status **antes** de paginar.
- O resultado é ordenado por `startedAt` decrescente.
- `total` é a quantidade de registros filtrados, não o tamanho da página.
- Itens retornam `recordId`, `title`, `startedAt`, `finishedAt` e `status`.

Exemplo de resposta:

```json
{
  "items": [
    {
      "recordId": "record-0001",
      "title": "Registro-0001",
      "startedAt": "2026-11-11T10:22:00.000Z",
      "finishedAt": "2026-11-11T10:23:00.000Z",
      "status": 1
    }
  ],
  "page": 1,
  "pageSize": 10,
  "total": 1
}
```

### REQ-13 — Detalhes do registro

`GET /records/:recordId` devolve os dados completos de um registro do próprio usuário:

- `recordId`
- `title`
- `startedAt`
- `finishedAt`
- `status`
- `dataType` (tipos registrados; no seed atual, `IMAGE`/`VIDEO`)
- `nOfImages`
- `nOfVideos`
- `userId` (usuário responsável)

Registro inexistente **ou de outro usuário** responde `404`, sem revelar a existência do registro alheio.

Exemplo de resposta:

```json
{
  "recordId": "record-0000",
  "title": "Registro-0000",
  "startedAt": "2026-11-10T20:21:00.000Z",
  "finishedAt": "",
  "status": 0,
  "dataType": ["IMAGE", "IMAGE", "VIDEO"],
  "nOfImages": 2,
  "nOfVideos": 1,
  "userId": "25e74d09-a55e-4ac1-b12d-3e55ef92b034"
}
```

### Status e tipos

`RecordStatus` é um enum numérico:

| Nome          | Valor |
| ------------- | ----- |
| `IN_PROGRESS` | `0`   |
| `COMPLETED`   | `1`   |
| `FAILED`      | `2`   |

A query usa o **nome** (`?status=COMPLETED`) e a resposta devolve o **código numérico**.

`DataType` também é um enum numérico (`IMAGE = 0`, `VIDEO = 1`), mas o seed atual usa os nomes em `dataType` para facilitar a leitura dos dados mockados.

---

## Endpoints

| Método | Rota                 | Acesso      | Respostas                                                              |
| ------ | -------------------- | ----------- | ---------------------------------------------------------------------- |
| `GET`  | `/records`           | `X-User-Id` | `200` lista paginada; `400` query inválida; `401` sem header           |
| `GET`  | `/records/:recordId` | `X-User-Id` | `200` detalhe; `401` sem header; `404` inexistente ou de outro usuário |

O API Gateway já expõe essas mesmas rotas e injeta o `X-User-Id` a partir do JWT, descartando qualquer valor enviado pelo cliente. O Serviço de Registros deve ser acessado pelo gateway, não diretamente pelo cliente.

### Parâmetros de `GET /records`

| Parâmetro  | Obrigatório | Padrão | Descrição                              |
| ---------- | ----------- | ------ | -------------------------------------- |
| `page`     | Sim         | —      | Página desejada (numérica)             |
| `pageSize` | Não         | `10`   | Quantidade de itens por página         |
| `status`   | Não         | —      | `IN_PROGRESS`, `COMPLETED` ou `FAILED` |

---

## Dados mockados

O `JsonRecordsRepository` relê o arquivo a cada consulta, sem carregar nada no boot:

- Ordem de leitura: `RECORDS_DB_PATH` (padrão `./database/records.json`) e, se ele não existir, `RECORDS_SEED_PATH` (padrão `./database/seed.json`). Sem nenhum dos dois, a lista é vazia.
- O Registros nunca grava. A Captura escreve em `records.json` (copy-on-first-write a partir do seed, que nunca é alterado).
- Leitura com retry em `EPERM`/`EBUSY`; falha persistente ou JSON inválido responde `503`.
- O caminho é relativo ao diretório de execução; rode via `pnpm --filter records ...` para que o cwd seja `apps/records`.
- O seed atual tem dois registros do usuário de demonstração `25e74d09-a55e-4ac1-b12d-3e55ef92b034`.

---

## Execução

Pré-requisitos do monorepo: Node.js LTS e pnpm 12.18.0.

Na raiz do projeto:

```bash
pnpm install
node ./scripts/create-env.cjs      # cria .env.global.dev na raiz e .env.local.dev de cada app (não sobrescreve)
pnpm --filter records start:dev
```

O `.env.local.dev` do Registros é criado vazio, porque o serviço não tem variáveis privadas. O serviço sobe por padrão na porta `3002`.

```bash
pnpm --filter records start        # build + execução
pnpm --filter records start:dev    # watch
pnpm --filter records start:prod   # dist/main
pnpm --filter records build
```

### Variáveis de ambiente

| Variável               | Padrão                    | Arquivo | Uso                                                     |
| ---------------------- | ------------------------- | ------- | ------------------------------------------------------- |
| `RECORDS_SERVICE_PORT` | `3002`                    | global  | Porta HTTP do serviço                                   |
| `FRONTEND_URL`         | `http://localhost:3000`   | global  | Origem liberada no CORS                                 |
| `RECORDS_DB_PATH`      | `./database/records.json` | global  | Arquivo de registros lido (compartilhado com a Captura) |
| `RECORDS_SEED_PATH`    | `./database/seed.json`    | global  | Seed usado quando o arquivo de registros não existe     |

Os scripts carregam `../../.env.global.dev` (compartilhado) e depois `.env.local.dev`, que hoje não tem variáveis privadas. O serviço não lê `JWT_SECRET`; a autenticação é responsabilidade do gateway.

---

## Testes

| Script                           | O que cobre                                                     |
| -------------------------------- | --------------------------------------------------------------- |
| `pnpm --filter records test:e2e` | Testes e2e de REQ-12/REQ-13 com `AppModule` real + fake repo    |
| `pnpm --filter records test`     | Testes unitários de services, parser, filtro e repositório JSON |
| `pnpm --filter records lint`     | Oxlint com type-aware em `src/` e `test/`                       |
| `pnpm --filter records build`    | Build NestJS                                                    |

Os testes e2e cobrem:

- `401` sem `X-User-Id`.
- `400` para `page` ausente ou não numérica.
- Isolamento por usuário na listagem e no detalhe.
- Campos dos DTOs de lista e de detalhe.
- Filtro por status, inclusive `IN_PROGRESS` (`0`).
- Ordenação por `startedAt` decrescente.
- Paginação com `total` correto e página além do fim.
- `404` para registro de outro usuário ou inexistente.

O teste híbrido usa o seed real para integração e um `FakeRecordsRepository` para cenários determinísticos (`test/support/fake-records.repository.ts`).

---

## Diagramas

- [Fluxo REQ-12](../../docs/diagrams/fluxo-req-12.md)
- [Sequência REQ-12](../../docs/diagrams/sequencia-req-12.md)
- [Fluxo REQ-13](../../docs/diagrams/fluxo-req-13.md)
- [Sequência REQ-13](../../docs/diagrams/sequencia-req-13.md)
- [UML do serviço](../../docs/diagrams/uml-records.md)

---

## Limitações conhecidas

- O detalhe não traz os artefatos (prints e vídeo). O web lê cada um deles no Serviço de Captura, em `GET /captures/:id/artifacts/:name` (via gateway); a rota antiga `GET /captures/:id/artifact` continua só como compatibilidade. A leitura deve passar para o Registros (ver `PENDING.md`, seção 9).
- A listagem usada pelo web ainda carrega até 1000 registros para filtrar no navegador (ver `PENDING.md`, seção 10).

Consulte [PENDING.md](PENDING.md) para persistência real, integridade no registro, caminho dos arquivos, `start:prod`, validação de query e demais dívidas técnicas.
