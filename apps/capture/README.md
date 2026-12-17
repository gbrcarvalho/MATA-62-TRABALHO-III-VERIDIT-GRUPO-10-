# Serviço de Captura

Implementa REQ 08 (iniciar registro), REQ 09 (concluir gravação), REQ 10 (confirmar gravação por e-mail), REQ 11a (concluir captura de tela) e REQ 11b (confirmar captura de tela por e-mail).

Escopo: backend, com proxy autenticado no API Gateway (`/captures`, injeção de `X-User-Id`, `X-User-Email` e `X-User-Name` a partir do token). O web não tem página própria de captura; a página de registros tem um botão que chama essas rotas. O serviço confia nos headers `X-User-*` e não deve ser exposto fora do gateway.

Arquitetura: ports & adapters. `domain/` tem entidades e portas, `application/` tem os casos de uso e `infra/` tem os adaptadores (controllers, DTOs, motores, storage, gateways, registros e fila). Veja `docs/diagrams/uml-capture.md`. Regras de trabalho estão em [`AGENTS.md`](AGENTS.md); pendências, desvios e itens fora do escopo estão em [`PENDING.md`](PENDING.md).

## Como rodar

```bash
pnpm install
pnpm --filter capture start:dev
```

Porta padrão: `3005` (`CAPTURE_SERVICE_PORT`). Os scripts de teste e build compilam `@veridit/integrity`, `@veridit/contracts` e `@veridit/messaging` antes.

Para captura real com Chromium:

```bash
pnpm --filter capture exec playwright install chromium   # o pacote playwright já é dependência
CAPTURE_ENGINE=playwright pnpm --filter capture start:dev
```

## Variáveis

| Variável                                             | Padrão                             | Descrição                                                                  |
| ---------------------------------------------------- | ---------------------------------- | -------------------------------------------------------------------------- |
| `CAPTURE_SERVICE_PORT`                               | `3005`                             | Porta HTTP (global, `.env.global.dev` da raiz)                             |
| `CAPTURE_ENGINE`                                     | `fake`                             | `fake` (PNG 1×1 e MP4 sintético) ou `playwright`                           |
| `CAPTURE_STORAGE_DIR`                                | `./storage`                        | Artefatos write-once em `captures/<id>/<arquivo>`                          |
| `CAPTURE_DB_PATH`                                    | `./database/captures.json`         | Estado das capturas (próprio do serviço)                                   |
| `CAPTURE_MAX_DURATION_MINUTES`                       | `10`                               | Tempo máximo de captura; deve ser menor que `RESERVATION_TTL_MINUTES` (30) |
| `CAPTURE_RECONCILE_INTERVAL_MINUTES`                 | `5`                                | Intervalo da reconciliação de créditos e registros                         |
| `CAPTURE_ALLOW_PRIVATE_URLS`                         | `false`                            | Permite URLs locais ou privadas                                            |
| `CREDITS_SERVICE_URL`                                | `http://localhost:3003`            | Serviço de Créditos                                                        |
| `HTTP_TIMEOUT_MS`                                    | `5000`                             | Timeout das chamadas ao Créditos (global, compartilhado com o gateway)     |
| `RECORDS_DB_PATH`                                    | `../records/database/records.json` | Arquivo de registros compartilhado (escrita)                               |
| `RECORDS_SEED_PATH`                                  | `../records/database/seed.json`    | Seed usado na primeira escrita; nunca é alterado                           |
| `INTEGRITY_SIGNING_SECRET`                           | —                                  | Segredo do HMAC (mínimo 32 caracteres; obrigatório em produção)            |
| `PLAYWRIGHT_HEADLESS`                                | `true`                             | Navegador sem interface                                                    |
| `PLAYWRIGHT_TIMEOUT_MS`                              | `30000`                            | Timeout de navegação                                                       |
| `QUEUE_PROVIDER`                                     | `memory`                           | `memory`, `rabbitmq` ou `filesystem` (mesmas variáveis do Notificações)    |
| `QUEUE_DIRECTORY`, `RABBITMQ_*`, `RABBITMQ_PREFETCH` | —                                  | Configuração da fila, lida por `@veridit/messaging`                        |

`memory` e `filesystem` são proibidos com `NODE_ENV=production`.

## Endpoints

| Método | Rota                      | Headers                                    | Resposta                                                                                                    |
| ------ | ------------------------- | ------------------------------------------ | ----------------------------------------------------------------------------------------------------------- |
| `GET`  | `/health`                 | —                                          | `200 { status: 'ok' }`                                                                                      |
| `POST` | `/captures`               | `X-User-Id`, `X-User-Email`, `X-User-Name` | `201` (`COMPLETED` para tela, `CAPTURING` para vídeo, `INTERRUPTED` em falha); `400`, `401`, `422`, `502`   |
| `GET`  | `/captures/:id`           | `X-User-Id`                                | `200`; `404` para captura de outro usuário                                                                  |
| `POST` | `/captures/:id/complete`  | `X-User-Id`                                | `200` (idempotente se já concluída); `409` se interrompida; `502` se o registro não for gravado (repetível) |
| `POST` | `/captures/:id/interrupt` | `X-User-Id`                                | `200` (idempotente); `409` se concluída                                                                     |
| `GET`  | `/captures/:id/artifact` | `X-User-Id`                                | `200` com a imagem (`image/png`); `404` se a captura não for do usuário ou não tiver imagem                 |

Erros seguem o formato `{ statusCode, error, message }`.

## Estados

Estado da captura: `RESERVED → CAPTURING → SEALING → COMPLETED`, com `INTERRUPTED` a partir de qualquer estado não terminal.

Estado do crédito (`creditState`): `NONE`, `RESERVED`, `COMMITTED`, `COMMIT_PENDING`, `RELEASED`, `RELEASE_PENDING` e `UNSETTLED`. `UNSETTLED` significa reserva expirada ou já liquidada e exige revisão manual.

## Testes

```bash
pnpm --filter capture test              # unitários
pnpm --filter capture test:e2e          # HTTP com Créditos e Registros substituídos
PLAYWRIGHT_E2E=1 pnpm --filter capture test   # inclui o teste com Chromium real
```

## Dívidas

A lista completa, com prioridade e próximo passo, está em [`PENDING.md`](PENDING.md). Resumo:

- Os headers `X-User-*` são confiados; o serviço depende do gateway para autenticação.
- `records.json` é compartilhado com o Registros, o que desvia da ADR-006 (`docs/desvios/DESVIO-ADR006-registros-compartilhado.md`). Escala limitada a uma instância por host.
- Reserva síncrona no início: sem Créditos, não há captura (`docs/desvios/DESVIO-ADR003-reserva-sincrona.md`).
- Débito pode ficar pendente após a conclusão (`docs/desvios/DESVIO-ADR011-debito-pendente.md`).
- Timestamp local, não RFC 3161.
- Playwright gera WebM; MP4 exigiria ffmpeg.
- Sem idempotência por `messageId` na fila nem DLQ no Capture (responsabilidade da fila e do Notificações).
- Armazenamento local, não WORM real (S3/Object Lock).
- Sem banco relacional; estado em JSON com escrita atômica e mutex em processo.
- Motor de captura roda no mesmo processo da API, sem isolamento (ADR-010).
