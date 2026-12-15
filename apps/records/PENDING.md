# Pendências — Serviço de Registros

Atualizado em 14/12/2026.

Este documento lista o que ainda falta para o Serviço de Registros operar de ponta a ponta em produção. O serviço implementa **REQ-12** (listar) e **REQ-13** (detalhar), somente leitura, sobre um arquivo JSON. Quem grava esse arquivo é o Serviço de Captura (desvio da ADR-006, ver `docs/desvios/DESVIO-ADR006-registros-compartilhado.md`).

---

## 1. Persistência real (PostgreSQL + Prisma)

**Objetivo:** substituir o `JsonRecordsRepository` por persistência real no schema `registros`, conforme ADR-005 e ADR-006. Enquanto isso não existir, o arquivo compartilhado com a Captura continua sendo um desvio.

- Criar o modelo de `EvidenceRecord` no PostgreSQL.
- Adicionar migrations em `database/migrations`.
- Implementar `PrismaRecordsRepository` (ou equivalente) atrás da porta `RecordsRepository`.
- Selecionar o provider por configuração (`DB_PROVIDER`), mantendo o JSON para desenvolvimento e testes.
- Garantir índices para `userId + startedAt` e `userId + status`, já que a listagem filtra por usuário/status e ordena por data.
- Definir a paginação em banco (`LIMIT/OFFSET` ou cursor) sem carregar tudo em memória.
- Com banco real, a escrita passa a ser da Captura por contrato de dados (ou por evento), e o Registros deixa de compartilhar o arquivo.

**Relacionado:** ADR-005, ADR-006, `docs/desvios/DESVIO-ADR006-registros-compartilhado.md`.

---

## 2. Integração com a Captura e integridade

**Objetivo:** os registros são produzidos pelo fluxo de captura. Esse fluxo já existe, mas a integridade ainda não aparece no registro.

- A Captura grava o registro no início (`status: 0`), na conclusão (`status: 1`) e na falha (`status: 2`), no arquivo `records.json` (ver `apps/capture/PENDING.md`).
- O registro não carrega hash, assinatura nem referência ao artefato selado. O detalhe (REQ-13) não expõe esses dados, então não há como verificar a integridade a partir do Registros.
- Definir o contrato de integridade do registro (campos de hash, carimbo de tempo, assinatura e nome do artefato) e expô-lo no detalhe.
- Verificação de manifesto (`verifyManifest` de `@veridit/integrity`) não está disponível no Registros. Fica para REQ-14/REQ-15.

**Relacionado:** ADR-009, ADR-010.

---

## 3. Caminho dos arquivos e resiliência da leitura

O `JsonRecordsRepository` relê o arquivo a cada consulta (sem cache de boot), com esta ordem:

- `RECORDS_DB_PATH` (padrão `./database/records.json`);
- se ele não existir, `RECORDS_SEED_PATH` (padrão `./database/seed.json`);
- se nenhum existir, lista vazia.

Pendências desse trecho:

- Os padrões são relativos ao diretório de execução. Rodar fora de `apps/records` faz o arquivo não ser encontrado e a listagem volta vazia sem erro. Resolver com `import.meta.dirname` ou exigir o caminho absoluto por ambiente.
- Não há validação do formato do arquivo. JSON inválido responde `503` em cada consulta, sem falha no boot, então o problema só aparece em tempo de uso.
- Leitura com retry em `EPERM`/`EBUSY` (Windows, enquanto a Captura faz o rename). Se persistir, responde `503`.

---

## 4. Execução em produção

O script `start:prod` está com a ordem incorreta do `--env-file`:

```json
"start:prod": "node dist/main --env-file=../../.env"
```

O Node espera a flag antes do script. Corrigir para `node --env-file=../../.env dist/main`. Hoje o `.env` da raiz não é carregado por esse script. Os scripts de desenvolvimento (`start`, `start:dev`, `start:debug`) já usam `--env-file` corretamente via Nest CLI.

Também não há `enableShutdownHooks()` em `src/main.ts`, diferente dos demais serviços.

---

## 5. Validação e contrato da query

- `page` só é validada como presença e número; `page=0` ou negativa é aceita e produz resultado inconsistente.
- `pageSize` aceita valores negativos; `pageSize=0` cai no padrão `10`.
- `status` inválido é ignorado silenciosamente (sem `400`).
- `status` numérico (`0`, `1`, `2`) não é interpretado; apenas os nomes do enum funcionam.
- As mensagens de erro do `parseListRecordsQuery` (`InvalidRecordsQuery`) estão em português, mas a validação é manual, sem `class-validator` nem Standard Schema.
- Não há limite máximo de `pageSize`.

---

## 6. Tipagem e formato dos dados

- O seed usa `dataType` como strings (`"IMAGE"`, `"VIDEO"`), enquanto o enum TypeScript `DataType` é numérico. A Captura grava no mesmo formato (`["IMAGE"]` ou `["VIDEO"]`).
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

- Os testes unitários cobrem os application services, o parser de query, o filtro de exceções e o `JsonRecordsRepository` (preferência por `records.json`, fallback para o seed e lista vazia sem arquivos).
- Não há teste para `503` (falha persistente de leitura nem JSON inválido), nem para o retry em `EPERM`/`EBUSY`.
- Faltam testes unitários dos DTOs.
- Os testes e2e dependem do seed e do diretório `apps/records` como cwd.
- Não há teste de leitura concorrente com a escrita da Captura (rename no Windows).
- Não há testes de carga/performance para listagens grandes.
- Não há testes de contrato compartilhados com o API Gateway ou o frontend.

---

## 9. Documentação do monorepo

- O `AGENTS.md` da raiz foi atualizado para o estado atual dos registros (leitura a cada consulta e escrita pela Captura). Manter alinhado quando o contrato mudar.
- O `records.json` é ignorado pelo Git (`.gitignore`), assim como o seed não é alterado pela Captura.
