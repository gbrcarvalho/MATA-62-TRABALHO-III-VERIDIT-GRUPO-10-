# Pendências — API Gateway

Atualizado em 15/12/2026.

Este documento lista o que ainda falta no `apps/api-gateway`, separando dívidas aceitas, melhorias operacionais e itens fora do escopo desta entrega.

## Prioridade alta

### 1. URLs dos upstreams configuráveis

**Situação atual:** `src/routes.ts` monta as URLs com `http://localhost:${PORTA}`.

**Impacto:** funciona no desenvolvimento local, mas quebra em Docker, Kubernetes ou qualquer ambiente em que Contas e Registros não estejam no mesmo host.

**Próximo passo:** aceitar URLs completas por ambiente, por exemplo `ACCOUNTS_SERVICE_URL` e `RECORDS_SERVICE_URL`, mantendo as portas apenas como fallback local.

### 2. Revogação de token compartilhada

**Situação atual:** o gateway revoga o `jti` em memória (`InMemoryTokenRepository`).

**Impacto:** a lista de revogados se perde no restart e não é compartilhada entre instâncias. Um token revogado em uma instância continua válido em outra.

**Próximo passo:** persistir a revogação em Redis ou banco, com TTL igual ao `exp` do token. É uma dívida aceita no curto prazo, mas bloqueante para produção com mais de uma instância.

### 3. Rate limiting

**Situação atual:** `main.ts` aplica `express-rate-limit` em dois níveis: 10 requisições por minuto por IP em `/auth/login`, `/accounts`, `/auth/forgot-password` e `/auth/reset-password`, e 300 por minuto por IP no restante. O contador fica em memória, por instância. A dependência `@nestjs/throttler`, que não era usada, foi removida.

**Impacto:** o limite do tráfego geral ainda é compartilhado por todos os proxies de um mesmo IP. Atrás de um proxy reverso, todos os clientes podem parecer um único IP, a menos que `trust proxy` esteja configurado. Os contadores não são compartilhados entre instâncias.

**Próximo passo:** configurar `trust proxy` no ambiente de deploy e, se houver mais de uma instância, mover o contador para um armazenamento compartilhado (Redis ou o proxy reverso).

### 4. Endurecimento do JWT

**Situação atual:** o gateway valida a assinatura HS256 e os claims `sub`, `jti`, `exp` e `type`.

**Impacto:** não há validação de `issuer`/`audience`, tolerância de relógio nem estratégia de rotação de chave.

**Próximo passo:** definir `issuer` e `audience` no Serviço de Contas e no gateway, além de um plano de rotação do `JWT_SECRET`.

## Prioridade média

### 5. Health check de dependências

**Situação atual:** `GET /health` responde apenas `{ "health": "ok" }`.

**Impacto:** o endpoint não indica se Contas ou Registros estão acessíveis; não serve como readiness probe.

**Próximo passo:** manter um liveness simples e adicionar um readiness que verifique os upstreams necessários.

### 6. CORS com múltiplas origens

**Situação atual:** o CORS está centralizado em `app.config.ts` e usa `FRONTEND_URL` (uma única origem). A chamada fixa em `main.ts` foi removida.

**Impacto:** múltiplos frontends, previews ou ambientes ainda exigem uma lista/regex.

**Próximo passo:** aceitar uma lista de origens permitidas por ambiente.

### 7. Observabilidade

**Situação atual:** não há request ID/correlation ID, logs estruturados, métricas ou tracing das chamadas proxy.

**Impacto:** fica difícil correlacionar uma falha no gateway com a chamada feita a Contas ou Registros.

**Próximo passo:** gerar/propagar `X-Request-Id`, registrar latência e status por upstream e integrar com a solução de observabilidade definida para o projeto.

### 8. Graceful shutdown

**Situação atual:** `main.ts` não habilita shutdown hooks.

**Impacto:** baixo hoje, mas relevante em deploy com rolling update ou encerramento de instâncias.

**Próximo passo:** chamar `app.enableShutdownHooks()` e avaliar timeouts de encerramento.

### 9. Validação de payload no gateway

**Situação atual:** login e cadastro apenas repassam o body; a validação fica no Serviço de Contas.

**Impacto:** requisições inválidas chegam ao upstream desnecessariamente.

**Próximo passo:** validar o formato mínimo no gateway para falhar rápido, sem duplicar as regras de negócio do Contas.

### 10. Retry e circuit breaker

**Situação atual:** não há retry nem circuit breaker nas chamadas aos upstreams.

**Impacto:** uma indisponibilidade temporária gera erro imediato para o usuário; não há proteção contra cascata de falhas.

**Próximo passo:** avaliar `@nestjs/resilience` apenas se o requisito de disponibilidade justificar. Para o escopo atual, o comportamento é aceitável.

## Qualidade e testes

### 11. Porta fixa no e2e de indisponibilidade

**Situação atual:** `test/upstream-errors.e2e-spec.ts` usa a porta fixa `3999`.

**Impacto:** o teste pode falhar se a porta estiver ocupada.

**Próximo passo:** obter uma porta livre dinamicamente antes de subir a aplicação de teste.

### 12. Cobertura duplicada

**Situação atual:** `gateway.module.spec.ts` e `test/app.e2e-spec.ts` cobrem praticamente o mesmo fluxo de records.

**Próximo passo:** manter unitários para regras e concentrar o fluxo HTTP completo no e2e, reduzindo duplicação.

### 13. Higiene dos testes

**Situação atual:** `gateway.module.spec.ts` usa `afterAll(() => app.close())` sem aguardar o fechamento e ainda mantém testes comentados de forgot/reset.

**Próximo passo:** aguardar `app.close()` e decidir se os testes comentados serão removidos ou implementados junto da funcionalidade futura.

### 14. Contrato OpenAPI

**Situação atual:** `@nestjs/swagger` gera o contrato em `/docs` e `/docs-json`, desligado em produção (`NODE_ENV=production`). Os DTOs de entrada são documentais e espelham os contratos dos serviços donos, sem validação no gateway.

**Pendências:**

- Respostas sem schema: os retornos são o `data` repassado pelo proxy (`any`), então só os corpos de entrada são descritos.
- Os DTOs espelham os serviços manualmente; nada verifica a deriva. Um teste que compare `/docs-json` com o contrato do serviço dono seria o próximo passo.
- O `cross-env` é necessário porque `NODE_ENV=...` não funciona no `cmd` do Windows.

## Dívidas aceitas e itens fora de escopo

- Proxy de notificações — o serviço não expõe rotas públicas a encaminhar.
- Migrations, banco PostgreSQL, fila e infraestrutura real — previstos nas ADRs, fora desta entrega.

## Fora do gateway, mas impacta o fluxo

- O frontend (`apps/web/src/services/records.ts`) aceita `items` ou `_items` e mapeia `recordId` para `id`. Ainda é preciso conferir `createdAt`, `description` e `status` string contra `startedAt` e `status` numérico de Registros.

## Já implementado

- Proxy autenticado de `GET /records` e `GET /records/:recordId`.
- Proxy público de recuperação de senha (`/auth/forgot-password` e `/auth/reset-password`).
- Proxy autenticado das rotas de créditos e webhook público de pagamento (`POST /credits/webhooks/payment`).
- Proxy autenticado das rotas de captura (`POST /captures`, `GET /captures/:id`, `screenshots`, `recording/start`, `recording/stop`, `complete`, `interrupt`, `artifacts/:name` e `artifact`) e proxy WebSocket autenticado de `/captures/:id/stream` (token na primeira mensagem; `X-User-*` derivados do token). O upgrade do WebSocket não passa pelo rate limit HTTP.
- Injeção de `X-User-Id` (e `X-User-Email`/`X-User-Name` na captura) a partir do token e descarte dos headers enviados pelo cliente.
- Repasse de query params da listagem.
- Logout com revogação local do `jti`.
- Validação local do JWT com HS256.
- Mapeamento de erros: 4xx/5xx do upstream preservados, 503 para indisponibilidade, 504 para timeout e 502 para falhas sem resposta, com testes unitários e e2e (`test/upstream-timeout.e2e-spec.ts` e `test/upstream-errors.e2e-spec.ts`).
- Timeout configurável por `HTTP_TIMEOUT_MS`.
- CORS configurável por `FRONTEND_URL`.
- Testes unitários e e2e do gateway.
- Remoção da dependência não usada `http-proxy-middleware`.

## Ordem sugerida

1. URLs configuráveis dos upstreams e readiness.
2. Rate limiting e endurecimento do JWT.
3. Revogação compartilhada.
4. Observabilidade.
5. Fechamento das lacunas de teste e contrato OpenAPI.
