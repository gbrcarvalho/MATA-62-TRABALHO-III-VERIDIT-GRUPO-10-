# Pendências — Serviço de Captura

Atualizado em 14/12/2026.

Este documento lista o que ainda falta no `apps/capture`, separando pendências abertas, desvios das ADRs, itens fora do escopo desta entrega e os itens do plano original que já foram resolvidos. A entrega cobre REQ-08, REQ-09, REQ-10, REQ-11a e REQ-11b, somente no backend.

## Já resolvido (plano original)

Estes itens constavam no plano de implementação e já não são pendências:

- **Scripts de start**: todos carregam `--env-file=../../.env.global.dev --env-file=.env.local.dev`, com `start:prod` no formato `node --env-file=... dist/main`.
- **Proxy no API Gateway**: as rotas `POST /captures`, `GET /captures/:id`, `POST /captures/:id/complete` e `POST /captures/:id/interrupt` passam pelo gateway com `AuthGuard`, que injeta `X-User-Id`, `X-User-Email` e `X-User-Name`.
- **Nome no token**: o JWT emitido pelo login passa a incluir `name`, então a captura recebe `X-User-Name` preenchido (tokens antigos continuam sem o claim até o próximo login).

## Prioridade alta

### 1. Persistência real da captura e do registro compartilhado

**Situação atual:** o estado das capturas fica em `database/captures.json` (arquivo próprio, escrita atômica com mutex em processo). Os registros ficam em `apps/records/database/records.json`, escrito pela Captura e lido pelo Registros. Esse arquivo compartilhado é o desvio da ADR-006.

**Impacto:** escala limitada a uma instância de cada serviço numa mesma máquina. Não há transação entre captura, registro e crédito. Corrupção do JSON falha no boot e exige intervenção manual.

**Próximo passo:** migrar para PostgreSQL com schemas por domínio e grants separados (ADR-006). Enquanto isso, o registro compartilhado segue como desvio documentado em `docs/desvios/DESVIO-ADR006-registros-compartilhado.md`.

### 2. Reserva síncrona no início

**Situação atual:** `POST /captures` reserva o crédito no Serviço de Créditos antes de persistir. Se o Créditos estiver indisponível, timeout ou responder erro (exceto `422`), o início responde `502` e nada é gravado.

**Impacto:** a disponibilidade do início depende do Créditos. Trade-off aceito para evitar captura sem saldo (ADR-011).

**Próximo passo:** outbox na Captura para reserva assíncrona. Documentado em `docs/desvios/DESVIO-ADR003-reserva-sincrona.md`.

### 3. Débito pendente após a conclusão

**Situação atual:** a conclusão salva o artefato e o registro mesmo quando o commit falha. A captura fica `COMPLETED` com `creditState = COMMIT_PENDING`, e a reconciliação tenta de novo a cada `CAPTURE_RECONCILE_INTERVAL_MINUTES`. Interrupção com falha de release fica `RELEASE_PENDING`, pelo mesmo mecanismo.

**Impacto:** o usuário pode receber o artefato sem o débito confirmado. Se a reserva expirar (`404` do Créditos), o estado vira `UNSETTLED` e exige revisão manual. Não há tela nem rotina de cobrança para essas pendências.

**Próximo passo:** definir o processo de revisão manual de `UNSETTLED` e a cobrança posterior com o produto. Documentado em `docs/desvios/DESVIO-ADR011-debito-pendente.md`.

### 4. Isolamento de execução do motor (ADR-010)

**Situação atual:** o motor de captura (`fake` ou `playwright`) roda no mesmo processo da API. O Playwright abre o Chromium no mesmo host.

**Impacto:** uma página maliciosa ou um travamento do navegador afeta o serviço. O ADR-010 pede execução isolada.

**Próximo passo:** executar o motor em processo ou contêiner separado, com limites de CPU, memória e tempo, e com rede restrita.

### 5. Proteção contra SSRF

**Situação atual:** a URL é validada (`http`/`https`, host válido) e IP privado ou local é bloqueado por padrão (`CAPTURE_ALLOW_PRIVATE_URLS=false`). Não há allowlist.

**Impacto:** a validação cobre a URL informada. Não há evidência nos testes de que redirecionamentos e a resolução DNS sejam revalidados a cada salto.

**Próximo passo:** avaliar revalidação após redirecionamentos e resolução DNS, e uma allowlist de domínios se o produto permitir.

### 6. Rate limiting e abuso de criação

**Situação atual:** não há limite de requisições em `POST /captures`. Cada chamada tenta reservar crédito e abrir uma sessão do motor.

**Impacto:** um cliente pode gerar reservas e sessões em excesso, mesmo sem saldo suficiente para concluir.

**Próximo passo:** limite por usuário e por IP, no gateway ou no próprio serviço, junto com o rate limiting das demais rotas autenticadas.

## Prioridade média

### 7. Integridade: carimbo de tempo e armazenamento

- **Carimbo local, não RFC 3161:** `SystemTimestampProvider` usa o relógio do servidor. A porta `TimestampProvider` permite trocar por uma TSA real.
- **Armazenamento não é WORM real:** artefatos são gravados com `wx` e `chmod 0444` best-effort. No Windows o `chmod` pode não ter efeito. Um S3 com Object Lock fica para depois.
- **Registro sem campos de integridade:** o registro compartilhado não carrega hash, assinatura nem referência ao artefato. O detalhe em `apps/records` (REQ-13) ainda não expõe esses dados.
- **Rotação de chave:** não há plano de rotação do `INTEGRITY_SIGNING_SECRET`. Manifestos já assinados dependem da chave usada na época.

### 8. Motor de captura

- **Formato de vídeo:** o Playwright gera WebM (`video/webm`); MP4 exige ffmpeg, que não está no projeto.
- **Chromium:** o motor real exige `pnpm --filter capture exec playwright install chromium`. O fake é o padrão e é o único usado nos testes sem navegador.
- **Timeouts:** `PLAYWRIGHT_TIMEOUT_MS` cobre a navegação. A navegação usa `waitUntil: 'load'` (não `networkidle`), para não esperar o timeout em páginas com requisições contínuas. Conteúdo carregado depois do `load` pode ficar de fora da captura. A captura continua síncrona no `POST /captures`, então o gateway (`HTTP_TIMEOUT_MS`) pode responder `504` enquanto a captura segue no servidor (ver captura assíncrona em aberto).

### 9. E-mail de conclusão

- A publicação é best-effort: falha vira evento `ERROR`, sem reverter a captura.
- Não há idempotência por `messageId` nem retry no Capture. Retry, DLQ e reprocessamento são do Serviço de Notificações e da fila (ver `apps/notifications/PENDING.md`).
- Não há outbox: uma falha entre o commit da conclusão e a publicação perde a mensagem.

### 10. Concorrência e escala

- O mutex é em processo. Duas instâncias do Capture na mesma máquina podem corromper `captures.json` e o `records.json`.
- A reconciliação usa `captures.lock` (criação com `wx`). Lock abandonado é assumido após 10 minutos. Essa estratégia depende do sistema de arquivos e não é um lock distribuído.

### 11. Verificação das entregas

- Os critérios de aceite da seção 13 do plano original não foram marcados como verificados nesta atualização. Rode os comandos de aceite (`pnpm --filter capture test`, `test:e2e`, `build`, além de `pnpm lint` na raiz) e atualize o status.
- O teste com Chromium real só roda com `PLAYWRIGHT_E2E=1` e o navegador instalado.

### 12. Frontend

- O web não tem página própria de captura. A página de registros (`apps/web/src/app/records/page.tsx`) tem um botão de simulação que chama `POST /captures` e `POST /captures/:id/complete` pelo gateway.
- Não há tela para acompanhar `CAPTURING`, `INTERRUPTED` nem `creditState` pendente (`COMMIT_PENDING`, `RELEASE_PENDING`, `UNSETTLED`). O botão mostra só o resultado final.
- Não há fluxo de interrupção no web.

### 13. Leitura do artefato para visualização

**Situação atual:** `GET /captures/:id/artifact` lê a imagem do próprio storage e a devolve ao dono da captura (via gateway). O web usa essa rota no modal de detalhes do registro.

**Problema:** a leitura da imagem para consulta é responsabilidade do Serviço de Registros, não da Captura. A Captura deveria só escrever. Esta rota é provisória.

**Próximo passo:** o Registros passa a expor a imagem (ver `apps/records/PENDING.md`, seção 9), e esta rota é removida depois da migração, junto com o proxy correspondente no gateway.

---

## Dívidas aceitas e itens fora de escopo

- Relatórios, ZIP e verificação de integridade no Serviço de Registros (REQ-14 e REQ-15).
- Cobrança automática de pendências `UNSETTLED`.
- Storage WORM real (S3 com Object Lock) e RFC 3161.
- DLQ, retry com backoff e idempotência da fila, que pertencem ao Serviço de Notificações.
- Allowlist de URLs e proteção SSRF mais elaborada.
- Banco PostgreSQL e migrations.

## Desvios das ADRs

Cada desvio tem um arquivo próprio em `docs/desvios/`, com contexto, motivo, riscos, mitigação e condição de saída:

| Desvio                                                      | Arquivo                                                                                                   |
| ----------------------------------------------------------- | --------------------------------------------------------------------------------------------------------- |
| ADR-006: registros compartilhados entre Captura e Registros | [`DESVIO-ADR006-registros-compartilhado.md`](../../docs/desvios/DESVIO-ADR006-registros-compartilhado.md) |
| ADR-003: reserva síncrona no início                         | [`DESVIO-ADR003-reserva-sincrona.md`](../../docs/desvios/DESVIO-ADR003-reserva-sincrona.md)               |
| ADR-011: débito pendente após a conclusão                   | [`DESVIO-ADR011-debito-pendente.md`](../../docs/desvios/DESVIO-ADR011-debito-pendente.md)                 |

## Ordem sugerida

1. Verificação dos critérios de aceite e execução do motor real (itens 11 e 8).
2. Revalidação de URLs e limite de criação (itens 5 e 6).
3. Isolamento do motor e tratamento de `UNSETTLED` (itens 3 e 4).
4. Persistência real e fim do registro compartilhado (item 1).
5. Campos de integridade no registro e no detalhe (item 7).
