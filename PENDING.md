# Pendências — Veridit (raiz)

Atualizado em 17/12/2026.

Este documento reúne as pendências que atravessam mais de um serviço. As pendências específicas de cada app estão no `PENDING.md` do próprio serviço (ver índice no fim). Quando um item aqui e um item de serviço tratarem do mesmo assunto, o serviço é a fonte de detalhe.

## Prioridade alta

### 1. Persistência real (ADR-0006)

**Situação atual:** nenhum serviço usa banco real. Contas lê `database/seed.json` em memória; Créditos e Captura usam repositórios em memória ou JSON local; Registros lê `records.json`, que a Captura também escreve.

**Impacto:** dados criados em runtime se perdem no restart. Não há transação entre serviços. O registro compartilhado (`apps/records/database/records.json`) é um desvio da ADR-006 (`docs/desvios/DESVIO-ADR006-registros-compartilhado.md`).

**Próximo passo:** PostgreSQL com schemas por domínio (`contas`, `creditos`, `captura`, `registros`), migrations em `database/migrations` e grants separados. Começar pelo Contas e pelo Créditos, que hoje já têm portas.

### 2. Revogação de JWT compartilhada e após troca de senha

**Situação atual:** o gateway revoga `jti` em memória. JWTs emitidos antes de um reset de senha continuam válidos até o `exp` (20 minutos por padrão).

**Impacto:** a revogação se perde no restart e não vale entre instâncias. Uma sessão comprometida segue válida após a troca de senha.

**Próximo passo:** revogação em Redis ou banco, com TTL igual ao `exp`, e uma estratégia de invalidação por versão de token ou denylist, coordenada entre Contas e gateway (ADR-0007).

### 3. Rate limiting

**Situação atual:** o gateway aplica `express-rate-limit` por IP, em memória: 10 requisições por minuto em login, cadastro e recuperação de senha, e 300 por minuto no restante. Não há limite por usuário nem no próprio serviço, e o webhook de pagamento, o início de captura e a compra de créditos só têm o limite geral.

**Impacto:** o limite é por instância e se perde no restart. Atrás de proxy reverso, sem `trust proxy`, todos os clientes contam como um IP. Força bruta por conta (com IPs distintos) e abuso de criação de reservas e sessões de captura continuam possíveis.

**Próximo passo:** limite por usuário e por e-mail nas rotas de autenticação, limite específico para início de captura e compra de créditos, e contadores compartilhados entre instâncias (Redis ou equivalente). Detalhes em `apps/api-gateway/PENDING.md`.

### 4. Confiança nos headers de identidade

**Situação atual:** Créditos, Registros e Captura confiam em `X-User-*`. O gateway injeta esses headers e descarta os enviados pelo cliente. Nenhum desses serviços valida JWT.

**Impacto:** se algum deles ficar acessível fora do gateway (porta exposta), a identidade pode ser forjada.

**Próximo passo:** rede interna no deploy (só o gateway exposto) e, se possível, verificação de origem nos serviços. Registrar isso na infraestrutura quando houver Docker ou nginx.

### 5. Webhook de pagamento sem validação de origem

**Situação atual:** `POST /credits/webhooks/payment` é público no gateway e não valida assinatura. Qualquer chamada com um `externalId` existente e não pago credita o saldo.

**Impacto:** risco direto de crédito sem pagamento. É a pendência de maior impacto financeiro.

**Próximo passo:** o plano está em `apps/credits/PENDING.md` (guard de assinatura, corpo bruto, consulta ao provedor e conferência de valor). Antes de produção, o endpoint não deve ser tratado como confiável.

### 6. Integração real com Mercado Pago e RabbitMQ

**Situação atual:** o pagamento usa `InMemoryPaymentGateway`. A fila usa `memory` por padrão; `rabbitmq` só funciona com broker provisionado, que não existe no repositório.

**Impacto:** o fluxo de compra e de e-mail não funciona de ponta a ponta fora de desenvolvimento.

**Próximo passo:** provisionar RabbitMQ (CloudAMQP ou local, ver `infrastructure/rabbitmq/README.md`) e implementar o adaptador do Mercado Pago em `apps/credits`.

Até lá, a confirmação de pagamento em desenvolvimento usa o simulador `scripts/payment-simulator.mjs` (ver `apps/credits/PENDING.md`).

## Prioridade média

### 7. Contrato entre frontend e serviços

- O web aceita `items` ou `_items` e mapeia `recordId` para `id` em `apps/web/src/services/records.ts`. Os demais campos (`startedAt`, `status` numérico) ainda precisam ser conferidos com a tela.
- `AccountResponseDto` expõe `createAt` (typo) por compatibilidade com o frontend. A correção depende de atualizar o web junto.
- A captura agora é uma sessão interativa: a página de registros cria o registro (`POST /captures` só reserva o crédito) e leva para `/records/[id]/gravacao`, que conecta ao WebSocket `/captures/:id/stream`, mostra o navegador remoto, envia mouse/teclado/rolagem e controla gravação, prints, conclusão e cancelamento. A página `/records` recarrega o estado ao voltar do fluxo; ao concluir/cancelar o saldo é atualizado via `/credits/balance`.
- Registros: a listagem carrega até 1000 registros do usuário e faz busca por título, filtro de status e paginação no front. Pendente: busca, status e paginação no backend (`apps/records/PENDING.md`, seção 10).
- Artefatos do registro: o detalhe busca `GET /captures/:id` e cada binário em `GET /captures/:id/artifacts/:name` (Captura, via gateway). Pendente: o Registros deve servir os artefatos, e não o Captura (`apps/records/PENDING.md`, seção 9; `apps/capture/PENDING.md`, item 13).
- Pendente no web: exibição do `creditState` (ex.: `COMMIT_PENDING`, `UNSETTLED`), streaming de vídeo com `Range` (hoje o arquivo inteiro é carregado por blob) e corte real do vídeo no trecho marcado (depende de ffmpeg).
- Não há testes de contrato compartilhados entre gateway, web e serviços.

### 8. Integridade e evidência

- Carimbo de tempo local, sem RFC 3161 (`packages/integrity`).
- Armazenamento write-once local, não WORM real (S3 com Object Lock). No Windows o `chmod` não tem efeito.
- O registro compartilhado não tem campos de integridade, e o detalhe (REQ-13) não os expõe.
- Rotação do `INTEGRITY_SIGNING_SECRET` não definida.
- Sessão interativa: navegações/redirecionamentos/popups são validados e bloqueados, mas sub-recursos (XHR, imagens, WebSockets) de uma página pública ainda podem alcançar rede interna; o upgrade do WebSocket não passa pelo rate limit HTTP. Registrado em `apps/capture/PENDING.md`.

### 9. Resiliência e fila

- Retry com backoff, DLQ com reprocessamento e idempotência por `messageId` ficam no Serviço de Notificações (`apps/notifications/PENDING.md`).
- Outbox transacional em Contas, Créditos e Captura para não perder mensagens após o commit.
- Gateway sem retry nem circuit breaker (`apps/api-gateway/PENDING.md`).

### 10. Operação e observabilidade

- Health check de dependências (readiness) no gateway e em Contas, que ainda não expõe `GET /health`.
- Request ID, logs estruturados e métricas. Não há correlação entre gateway e serviços.
- Graceful shutdown (`app.enableShutdownHooks()`) não está habilitado no gateway nem no Registros (Contas, Créditos, Captura e Notificações já habilitam).
- CORS aceita uma única origem (`FRONTEND_URL`).
- `start:prod` do Registros ainda passa `--env-file` depois do script, então o `.env` da raiz não é carregado (`apps/records/PENDING.md`).

### 11. Documentação e contratos

- Contrato OpenAPI (`@nestjs/swagger`) existe só no gateway (`/docs`, desligado com `NODE_ENV=production`). Os demais serviços ainda não têm contrato.

### 12. Atualização de status da compra no checkout

**Situação atual:** o checkout consulta `GET /credits/purchases` a cada 3 segundos enquanto a compra está `PENDING`. Ao ficar `PAID`, atualiza o saldo, mostra a confirmação por 3 segundos e redireciona para o dashboard.

**Impacto:** consulta periódica desnecessária e atraso de até 3 segundos. Funciona, mas é provisório.

**Próximo passo:** com o provedor real, o backend notifica o web (SSE ou WebSocket) quando a compra for confirmada, e o polling é removido.

## Dívidas aceitas e itens fora de escopo

- Banco PostgreSQL, migrations e infraestrutura (Docker, nginx, RabbitMQ provisionado) — previstos nas ADRs, fora desta entrega.
- Desvios documentados em `docs/desvios/`: ADR-003 (reserva síncrona na captura), ADR-006 (registros compartilhados) e ADR-011 (débito pendente após a conclusão).
- Verificação externa de e-mail e CPF no cadastro.
- Relatórios, ZIP e verificação no Registros (REQ-14 e REQ-15).
- Tipo de usuário `COMPANY` (D1).

## Índice dos PENDING por serviço

| Serviço      | Arquivo                                                          |
| ------------ | ---------------------------------------------------------------- |
| Contas       | [`apps/accounts/PENDING.md`](apps/accounts/PENDING.md)           |
| Registros    | [`apps/records/PENDING.md`](apps/records/PENDING.md)             |
| API Gateway  | [`apps/api-gateway/PENDING.md`](apps/api-gateway/PENDING.md)     |
| Créditos     | [`apps/credits/PENDING.md`](apps/credits/PENDING.md)             |
| Captura      | [`apps/capture/PENDING.md`](apps/capture/PENDING.md)             |
| Notificações | [`apps/notifications/PENDING.md`](apps/notifications/PENDING.md) |
