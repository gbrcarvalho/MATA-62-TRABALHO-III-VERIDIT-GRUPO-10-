# Pendências — API Gateway

Atualizado em 04/12/2026.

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

**Situação atual:** não há limite de requisições em `POST /auth/login` nem em `POST /accounts`.

**Impacto:** as rotas de autenticação ficam expostas a força bruta e abuso.

**Próximo passo:** avaliar `@nestjs/throttler` ou limite no proxy/reverse proxy, com regras específicas para login e cadastro.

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

**Situação atual:** `FRONTEND_URL` aceita uma única origem.

**Impacto:** múltiplos frontends, previews ou ambientes exigem uma lista/regex.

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

### 11. E2E de timeout (504)

**Situação atual:** o timeout é coberto por teste unitário do filtro; o e2e cobre indisponibilidade (503), mas não um upstream que fica pendurado até o timeout.

**Próximo passo:** adicionar um e2e com servidor local que não responde, usando um `HTTP_TIMEOUT_MS` curto.

### 12. Porta fixa no e2e de indisponibilidade

**Situação atual:** `test/upstream-errors.e2e-spec.ts` usa a porta fixa `3999`.

**Impacto:** o teste pode falhar se a porta estiver ocupada.

**Próximo passo:** obter uma porta livre dinamicamente antes de subir a aplicação de teste.

### 13. Cobertura duplicada

**Situação atual:** `gateway.module.spec.ts` e `test/app.e2e-spec.ts` cobrem praticamente o mesmo fluxo de records.

**Próximo passo:** manter unitários para regras e concentrar o fluxo HTTP completo no e2e, reduzindo duplicação.

### 14. Higiene dos testes

**Situação atual:** `gateway.module.spec.ts` usa `afterAll(() => app.close())` sem aguardar o fechamento e ainda mantém testes comentados de forgot/reset.

**Próximo passo:** aguardar `app.close()` e decidir se os testes comentados serão removidos ou implementados junto da funcionalidade futura.

### 15. Contrato OpenAPI

**Situação atual:** as rotas são documentadas apenas no README e no código.

**Próximo passo:** avaliar `@nestjs/swagger` para gerar um contrato verificável das rotas do gateway.

## Dívidas aceitas e itens fora de escopo

- Limpeza dos endpoints legados `POST /auth/logout` e `POST /auth/verify` do Serviço de Contas.
- Proxy de notificações — o serviço não expõe rotas públicas a encaminhar.
- Migrations, banco PostgreSQL, fila e infraestrutura real — previstos nas ADRs, fora desta entrega.

## Fora do gateway, mas impacta o fluxo

- O Serviço de Registros serializa `_items` em vez de `items`, enquanto o frontend espera `data.items`.
- O frontend espera `id`, `createdAt`, `description` e `status` string; Registros devolve `recordId`, `startedAt` e `status` numérico.
- A listagem de Registros pagina antes de filtrar por usuário/status e retorna `total` incorreto.

## Já implementado

- Proxy autenticado de `GET /records` e `GET /records/:recordId`.
- Proxy público de recuperação de senha (`/auth/forgot-password` e `/auth/reset-password`).
- Proxy autenticado das rotas de créditos e webhook público de pagamento (`POST /credits/webhooks/payment`).
- Proxy autenticado das rotas de captura (`POST /captures`, `GET /captures/:id`, `complete` e `interrupt`).
- Injeção de `X-User-Id` (e `X-User-Email`/`X-User-Name` na captura) a partir do token e descarte dos headers enviados pelo cliente.
- Repasse de query params da listagem.
- Logout com revogação local do `jti`.
- Validação local do JWT com HS256.
- Mapeamento de erros: 4xx/5xx do upstream preservados, 503 para indisponibilidade, 504 para timeout e 502 para falhas sem resposta, com testes e2e para as rotas novas.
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
