# Pendências — Serviço de Registros

Este documento lista o que ainda falta para o Serviço de Registros operar de ponta a ponta em produção. Nesta fase, o serviço implementa apenas **REQ-12** (listar) e **REQ-13** (detalhar) sobre um seed JSON em memória.

---

## 1. Persistência real (PostgreSQL + Prisma)

**Objetivo:** substituir o `JsonRecordsRepository` por persistência real no schema `registros`, conforme ADR-005 e ADR-006.

- Criar schema/modelo de `EvidenceRecord` no PostgreSQL.
- Adicionar migrations em `database/migrations`.
- Implementar `PrismaRecordsRepository` (ou equivalente) atrás da porta `RecordsRepository`.
- Selecionar o provider por configuração (`DB_PROVIDER`), mantendo o mock para desenvolvimento e testes.
- Garantir índices para `userId + startedAt` e `userId + status`, já que a listagem filtra por usuário/status e ordena por data.
- Definir comportamento para paginação em banco (`LIMIT/OFFSET` ou cursor) sem carregar tudo em memória.

**Relacionado:** ADR-005, ADR-006.

---

## 2. Integração com captura e integridade

**Objetivo:** os registros hoje são apenas fixtures. Eles precisam ser produzidos pelo fluxo real de captura.

- O `apps/capture` ainda não cria registros no Serviço de Registros.
- Não há campos de hash, carimbo de tempo, assinatura ou referência ao artefato capturado.
- A biblioteca compartilhada `packages/integrity` ainda está vazia.
- O detalhe do registro (REQ-13) precisará expor/validar os dados de integridade quando a captura existir (ADR-009 e ADR-010).
- Definir contrato interno entre captura e registros (HTTP ou evento) para criação do registro com status inicial `IN_PROGRESS` e atualização para `COMPLETED`/`FAILED`.

**Relacionado:** ADR-009, ADR-010.

---

## 3. Caminho do seed e resiliência do repositório

O `JsonRecordsRepository` lê `./database/seed.json` relativo ao diretório de execução:

- Se o processo for iniciado de outro diretório, o arquivo não é encontrado e o repositório cai silenciosamente em lista vazia (`ENOENT -> []`).
- O caminho pode ser resolvido com `import.meta.dirname` ou variável de ambiente.
- O arquivo é carregado uma única vez no boot; não há recarga em runtime.
- Não há validação do formato do seed; um JSON inválido quebra o boot.

---

## 4. Execução em produção

O script `start:prod` está com a ordem incorreta do `--env-file`:

```json
"start:prod": "node dist/main --env-file=../../.env"
```

O Node espera a flag antes do script (`node --env-file=../../.env dist/main`). Na prática, o `.env` da raiz não é carregado nesse script. Os scripts de desenvolvimento (`start`, `start:dev`, `start:debug`) usam `--env-file` corretamente via Nest CLI.

---

## 5. Validação e contrato da query

- `page` só é validada como presença e número; `page=0` ou negativa é aceita e produz resultado inconsistente.
- `pageSize` aceita valores negativos; `pageSize=0` cai no padrão `10`.
- `status` inválido é ignorado silenciosamente (sem `400`).
- `status` numérico (`0`, `1`, `2`) não é interpretado; apenas os nomes do enum funcionam.
- As mensagens de erro do `parseListRecordsQuery` (`InvalidRecordsQuery`) estão em português, mas o valor bruto da query não é validado com `class-validator`/Standard Schema; a validação é manual.
- Não há limite máximo de `pageSize`.

---

## 6. Tipagem e formato dos dados

- O seed usa `dataType` como strings (`"IMAGE"`, `"VIDEO"`), enquanto o enum TypeScript `DataType` é numérico. A interface `EvidenceRecord` declara `DataType[]`, mas o dado em runtime não segue esse tipo.
- `startedAt` e `finishedAt` são strings livres; não há validação de ISO 8601 nem conversão para `Date`.
- `finishedAt` ausente é representado por string vazia (`""`) na resposta, não por omissão do campo.
- `status` no JSON é numérico; consumidores precisam conhecer o enum.

---

## 7. Segurança e exposição

- O serviço confia integralmente no header `X-User-Id` e não valida JWT. Ele deve ficar acessível apenas pelo API Gateway; expor a porta `3002` diretamente permite falsificar identidade.
- Não há rate limiting nem limites de consulta por usuário.
- CORS é liberado para `FRONTEND_URL`; revisar a configuração em produção.

---

## 8. Testes

- Os testes unitários cobrem os application services, o parser de query e o filtro de exceções; faltam testes unitários do `JsonRecordsRepository` e dos DTOs.
- Os testes e2e dependem do seed e do diretório `apps/records` como cwd.
- Não há testes de carga/performance para listagens grandes.
- Não há testes de contrato compartilhados com o API Gateway ou o frontend.

---

## 9. Documentação do monorepo

O `AGENTS.md` da raiz ainda descreve dívidas antigas (`_items`, paginação antes do filtro, `nOfIVideos`) que já foram corrigidas neste serviço. A documentação raiz deve ser atualizada em uma etapa de consolidação.
