# Pendências — Serviço de Captura

Atualizado em 17/12/2026.

Este documento lista o que ainda falta no `apps/capture`, separando pendências abertas, desvios das ADRs, itens fora do escopo desta entrega e os itens do plano original que já foram resolvidos. A entrega cobre REQ-08, REQ-09, REQ-10, REQ-11a e REQ-11b, somente no backend.

## Já resolvido (plano original)

Estes itens constavam no plano de implementação e já não são pendências:

- **Scripts de start**: todos carregam `--env-file=../../.env.global.dev --env-file=.env.local.dev`, com `start:prod` no formato `node --env-file=... dist/main`.
- **Proxy no API Gateway**: as rotas HTTP `/captures` (criação, estado, prints, gravação, conclusão, interrupção e artefatos) e o WebSocket `/captures/:id/stream` passam pelo gateway. O `AuthGuard`/proxy WS injeta `X-User-Id`, `X-User-Email` e `X-User-Name` a partir do token; a primeira mensagem do WebSocket leva `{ token }`.
- **Nome no token**: o JWT emitido pelo login passa a incluir `name`, então a captura recebe `X-User-Name` preenchido (tokens antigos continuam sem o claim até o próximo login).
- **Sessão interativa**: o motor mantém uma sessão Chromium por registro, com screencast JPEG por WebSocket, entrada de mouse/teclado/rolagem, prints numerados, marcadores de vídeo e conclusão automática por tempo.
- **Frontend**: a página `/records/[id]/gravacao` exibe o navegador remoto, envia entradas, controla gravação/print/conclusão/cancelamento e o detalhe do registro mostra todos os artefatos e abre o vídeo no início marcado.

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

**Impacto:** a validação cobre a URL informada e as navegações/redirecionamentos observados pelo contexto do Playwright (`context.route` bloqueia navegações para URL não permitida; popups são fechados; downloads bloqueados com `acceptDownloads: false`). Sub-recursos carregados por uma página pública (XHR/fetch, imagens, fontes, WebSockets) **não** são filtrados nesta versão e ainda podem alcançar rede interna. O upgrade do WebSocket de transmissão não passa pelo rate limit HTTP do gateway.

**Próximo passo:** estender o guard de navegação para sub-recursos (ou isolar a rede do navegador), registrar a pendência nos documentos de segurança e avaliar revalidação DNS/allowlist.

### 6. Rate limiting e abuso de criação

**Situação atual:** o gateway aplica apenas o limite geral por IP (300 requisições por minuto, em memória); não há limite específico para `POST /captures`, nem para a abertura de sessões WebSocket. Cada chamada tenta reservar crédito e a sessão abre um navegador no motor.

**Impacto:** um cliente pode gerar reservas e sessões em excesso, mesmo sem saldo suficiente para concluir.

**Próximo passo:** limite por usuário e por IP, no gateway ou no próprio serviço, junto com o rate limiting das demais rotas autenticadas.

## Prioridade média

### 7. Integridade: carimbo de tempo e armazenamento

- **Carimbo local, não RFC 3161:** `SystemTimestampProvider` usa o relógio do servidor. A porta `TimestampProvider` permite trocar por uma TSA real.
- **Armazenamento não é WORM real:** artefatos são gravados com `wx` e `chmod 0444` best-effort. No Windows o `chmod` pode não ter efeito. Um S3 com Object Lock fica para depois.
- **Registro sem campos de integridade:** o registro compartilhado não carrega hash, assinatura nem referência ao artefato. O detalhe em `apps/records` (REQ-13) ainda não expõe esses dados.
- **Rotação de chave:** não há plano de rotação do `INTEGRITY_SIGNING_SECRET`. Manifestos já assinados dependem da chave usada na época.

### 8. Motor de captura

- **Formato/corte de vídeo:** o Playwright gera WebM (`video/webm`); MP4 exige ffmpeg, que não está no projeto. O `recordVideo` grava a sessão inteira e o trecho marcado (`videoMarkers.startMs`/`endMs`) fica apenas no manifesto assinado; cortar o arquivo para o trecho marcado exige ffmpeg e fica como pendência.
- **Chromium:** o motor real exige `pnpm --filter capture exec playwright install chromium`. O fake é o padrão e é o único usado nos testes sem navegador. Cada sessão ativa mantém um Chromium aberto; CPU e banda crescem com `CAPTURE_STREAM_FPS` (padrão 10; alvo de 15 fps após medição).
- **Timeouts:** `PLAYWRIGHT_TIMEOUT_MS` cobre a navegação. A navegação usa `waitUntil: 'load'` (não `networkidle`), para não esperar o timeout em páginas com requisições contínuas. O `POST /captures` não navega nem captura mais: a navegação acontece na abertura da sessão WebSocket. Falha ao abrir a sessão fecha o WebSocket com `4409`.
- **Entrada:** teclado sem suporte a IME e área de transferência nesta versão.

### 9. E-mail de conclusão

- A publicação é best-effort: falha vira evento `ERROR`, sem reverter a captura.
- Não há idempotência por `messageId` nem retry no Capture. Retry, DLQ e reprocessamento são do Serviço de Notificações e da fila (ver `apps/notifications/PENDING.md`).
- Não há outbox: uma falha entre o commit da conclusão e a publicação perde a mensagem.

### 10. Concorrência e escala

- O mutex é em processo. Duas instâncias do Capture na mesma máquina podem corromper `captures.json` e o `records.json`.
- A reconciliação usa `captures.lock` (criação com `wx`). Lock abandonado é assumido após 10 minutos. Essa estratégia depende do sistema de arquivos e não é um lock distribuído.

### 11. Verificação das entregas

- Os testes automatizados (`pnpm --filter capture test`, `test:e2e`, `build`) e o lint foram executados com o motor fake, incluindo o WebSocket. A verificação manual com Chromium real (sessão, entradas, vídeo marcado, print, conclusão, expiração e saldo) segue pendente de ambiente com navegador instalado.
- O teste com Chromium real só roda com `PLAYWRIGHT_E2E=1` e o navegador instalado.

### 12. Frontend

- A página `/records/[id]/gravacao` (`apps/web/src/app/records/[id]/gravacao/page.tsx`) conecta ao WebSocket, exibe quadros em `<img>`, envia mouse/teclado/rolagem convertidos para a viewport e oferece iniciar/parar gravação, captura de tela, concluir e cancelar (com confirmação) e aviso de 1 minuto. Reconecta à mesma sessão em caso de queda.
- O detalhe do registro carrega `GET /captures/:id` e mostra todos os prints e o vídeo (que busca o início marcado em `videoMarkers.startMs`). O vídeo carrega o arquivo inteiro em memória via blob (streaming com `Range` fica para depois); WebM toca em Chrome/Edge, Safari pode não tocar.
- Não há tela para `creditState` pendente (`COMMIT_PENDING`, `RELEASE_PENDING`, `UNSETTLED`).

### 13. Leitura do artefato para visualização

**Situação atual:** `GET /captures/:id/artifacts/:name` serve cada artefato (imagem ou vídeo) do próprio storage ao dono da captura (via gateway). O web usa essa rota no modal de detalhes. A rota antiga `GET /captures/:id/artifact` continua como compatibilidade para o primeiro artefato de imagem.

**Problema:** a leitura da imagem para consulta é responsabilidade do Serviço de Registros, não da Captura. A Captura deveria só escrever. Esta rota é provisória.

**Próximo passo:** o Registros passa a expor a imagem (ver `apps/records/PENDING.md`, seção 9), e esta rota é removida depois da migração, junto com o proxy correspondente no gateway.

---

## Dívidas aceitas e itens fora de escopo

- Relatórios, ZIP e verificação de integridade no Serviço de Registros (REQ-14 e REQ-15).
- Cobrança automática de pendências `UNSETTLED`.
- Storage WORM real (S3 com Object Lock) e RFC 3161.
- DLQ, retry com backoff e idempotência da fila, que pertencem ao Serviço de Notificações.
- Allowlist de URLs e proteção SSRF mais elaborada; filtragem de sub-recursos (XHR/imagens/WebSockets) para rede interna.
- Corte real do vídeo no trecho marcado (depende de ffmpeg).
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
