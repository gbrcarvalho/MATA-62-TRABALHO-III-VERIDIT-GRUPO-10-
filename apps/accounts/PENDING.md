# Pendências — Serviço de Contas

Atualizado em 17/12/2026.

Este documento lista o que ainda falta no `apps/accounts`, separando dívidas aceitas, melhorias operacionais e itens fora do escopo desta entrega.

## Prioridade alta

### 1. Persistência real de contas

**Situação atual:** o `JsonAccountRepository` carrega `database/seed.json` em memória. Contas criadas em runtime são perdidas ao reiniciar e não há escrita no arquivo.

**Impacto:** o serviço não atende ao cadastro e ao login de forma durável. Qualquer deploy ou restart invalida as contas criadas, e mais de uma instância teria visões diferentes dos dados.

**Próximo passo:** implementar o repositório PostgreSQL no schema de Contas (ADR-0006), com migrations, índices únicos para `email` e `cpf` e uma rotina de seed para desenvolvimento. A entidade, as portas e os serviços de aplicação já estão separados da infraestrutura.

### 2. Persistência e consumo atômico dos tokens de reset

**Situação atual:** os tokens ficam no `InMemoryPasswordResetTokenRepository`. São perdidos no restart, não são compartilhados entre instâncias e o fluxo de confirmação faz `find` seguido de `update` e `delete`, sem transação.

**Impacto:** um token válido pode deixar de funcionar após um restart, e duas requisições simultâneas com o mesmo token podem ambas passar pela validação antes da exclusão.

**Próximo passo:** persistir apenas o `tokenHash`, com TTL e índice único, e consumir o token de forma atômica (transação, `DELETE ... RETURNING` ou lock por token). O hash e o TTL de 1 hora já estão implementados.

### 3. Rate limiting

**Situação atual:** o gateway aplica `express-rate-limit` por IP, em memória, de 10 requisições por minuto em `POST /accounts`, `POST /auth/login`, `POST /auth/forgot-password` e `POST /auth/reset-password`. O Contas não tem limite próprio, e o limite por IP não protege contra ataques distribuídos nem por conta.

**Impacto:** login e cadastro ficam expostos a força bruta; `forgot-password` pode ser usado para bombardeio de e-mails e abuso de recursos.

**Próximo passo:** avaliar `@nestjs/throttler` ou limite no proxy/reverse proxy, com regras específicas por IP e por e-mail em login, cadastro e recuperação de senha.

### 4. Revogação de JWTs após a troca de senha

**Situação atual:** o reset atualiza a senha e apaga os tokens de reset, mas JWTs já emitidos continuam válidos até o `exp` (20 minutos por padrão).

**Impacto:** uma sessão comprometida permanece ativa mesmo depois de o usuário trocar a senha.

**Próximo passo:** definir uma estratégia de invalidação (versão de token na conta ou denylist de `jti`) e coordenar com o API Gateway, que é o ponto de validação da ADR-0007.

### 5. Integração da recuperação de senha com gateway e frontend

**Situação atual:** resolvido. `POST /auth/forgot-password` e `POST /auth/reset-password` são acessados pelo gateway como rotas públicas, sem `AuthGuard`, e as páginas `/forgot-password` e `/reset-password` existem no web.

**Próximo passo:** manter o contrato coberto por testes (ver item 17).

### 6. Validação externa de e-mail e CPF

**Situação atual:** o cadastro valida formato, política de senha e duplicidade local. Os `TODO` em `CreateAccountService` ainda não chamam serviços externos.

**Impacto:** não há prova de que o e-mail pertence ao usuário nem de que o CPF é válido e pertence à pessoa cadastrada. Isso também deixa o e-mail sem verificação de posse.

**Próximo passo:** integrar validação de CPF e um fluxo de verificação de e-mail (token de ativação) antes de considerar a conta plenamente verificada.

### 7. Operação da fila de e-mail em produção

**Situação atual:** com `QUEUE_PROVIDER=rabbitmq` ou `filesystem`, o `QueuePasswordResetNotifier` publica via `EmailQueuePublisher` e o Serviço de Notificações entrega por SMTP. A falha de publicação continua neutra para o cliente.

**Impacto:** com `QUEUE_PROVIDER=memory` (padrão de desenvolvimento) a mensagem não é entregue, só escrita no log. Sem broker provisionado (`RABBITMQ_URL` + `QUEUE_PROVIDER=rabbitmq`), a entrega real depende do spool `filesystem`, que é demo local. A publicação também é best-effort: não há retry/idempotência.

**Próximo passo:** provisionar RabbitMQ, configurar as variáveis e tratar retry/backoff e idempotência na Etapa E. Avaliar outbox para não perder a mensagem após o commit.

## Prioridade média

### 8. Health check e readiness

**Situação atual:** o Contas não expõe `GET /health`.

**Impacto:** não há como verificar se o processo está no ar nem se as dependências necessárias estão acessíveis em um deploy.

**Próximo passo:** adicionar um liveness simples e, quando houver banco, um readiness que valide a conexão.

### 9. CORS com múltiplas origens

**Situação atual:** `FRONTEND_URL` aceita uma única origem.

**Impacto:** múltiplos frontends, previews ou ambientes exigem uma lista ou regex.

**Próximo passo:** aceitar uma lista de origens permitidas por ambiente.

### 10. Observabilidade e logs

**Situação atual:** não há request ID/correlation ID, logs estruturados, métricas ou tracing dos casos de uso. O notificador de console registra o link completo, incluindo o token.

**Impacto:** fica difícil correlacionar falhas de cadastro, login ou envio. O log do token é aceitável apenas em desenvolvimento, mas precisa continuar proibido em produção.

**Próximo passo:** gerar/propagar `X-Request-Id`, registrar latência e resultado por operação e integrar com a solução de observabilidade do projeto. Manter o token fora dos logs de produção.

### 11. Graceful shutdown

**Situação atual:** `main.ts` não habilita shutdown hooks.

**Impacto:** baixo hoje, mas relevante em deploy com rolling update ou encerramento de instâncias.

**Próximo passo:** chamar `app.enableShutdownHooks()` e avaliar timeouts de encerramento.

### 12. Contrato OpenAPI

**Situação atual:** as rotas são documentadas apenas no README e no código.

**Próximo passo:** avaliar `@nestjs/swagger` para gerar um contrato verificável das rotas do Contas, incluindo os DTOs de cadastro, login e reset.

### 13. Gerenciamento de conta

**Situação atual:** o serviço expõe cadastro, login e recuperação de senha. Não há atualização de perfil, troca de senha autenticada, exclusão/anonymização nem encerramento de todas as sessões.

**Impacto:** o usuário não consegue manter os próprios dados pela API.

**Próximo passo:** definir com o produto quais operações entram no escopo e modelá-las como novos casos de uso, mantendo a regra de senha e a auditoria. A troca de senha autenticada pode reaproveitar a política e a invalidação de sessões.

## Qualidade e testes

### 14. E2E com o repositório JSON real

**Situação atual:** os e2e substituem `AccountRepository` por `FakeAccountsRepository`. O `JsonAccountRepository` tem teste unitário, mas não participa de um fluxo HTTP completo com o seed.

**Próximo passo:** adicionar um teste de integração que carregue um seed temporário, exercite cadastro/login e confirme que a conta criada aparece no repositório durante a execução.

### 15. Teste de boot da configuração de e-mail

**Situação atual:** a seleção do notificador ocorre em `accounts.module.ts` a partir de `QUEUE_PROVIDER`. Há testes e2e que verificam o notificador escolhido para `memory` e para a fila, mas não há teste de boot para `QUEUE_PROVIDER=memory` com `NODE_ENV=production`.

**Próximo passo:** adicionar um teste de composição que confirme que o boot falha nesse caso, garantindo que a validação não seja contornada na inicialização.

### 16. Concorrência no uso do token

**Situação atual:** não há teste de duas confirmações simultâneas com o mesmo token.

**Próximo passo:** cobrir o cenário junto da implementação de consumo atômico, garantindo que apenas uma requisição troque a senha e que a outra receba `400`.

### 17. Teste de contrato com o gateway e o web

**Situação atual:** o gateway tem e2e para o proxy de `forgot-password` e `reset-password`, mas não há teste de contrato compartilhado com o frontend.

**Próximo passo:** adicionar testes de contrato para os formatos de requisição e resposta de `forgot-password` e `reset-password`.

## Dívidas aceitas e itens fora de escopo

- Persistência mockada em `database/seed.json`, carregada em memória — dívida aceita nesta entrega.
- Tokens de reset em memória — dívida aceita nesta entrega.
- `ConsolePasswordResetNotifier` (usado com `QUEUE_PROVIDER=memory`) escreve o link e a mensagem no log, inclusive o token; `memory` é bloqueado em produção pelo módulo de fila.
- Rate limiting de cadastro, login e recuperação de senha só existe no gateway, por IP e em memória; o Contas não tem limite próprio.
- Ausência de validação externa de e-mail/CPF e de verificação de posse do e-mail.
- JWTs antigos continuam válidos após a troca de senha até expirarem.
- `AccountResponseDto` expõe `createAt` (grafia com typo) por compatibilidade com o frontend.
- Conta de demonstração `joao@example.com` / `000000` mantida como fixture do seed.
- Tipo `COMPANY` previsto para depois (D1); somente `COMMON` e `LAWYER` estão implementados.
- Migrations, banco PostgreSQL e broker RabbitMQ real — previstos nas ADRs, fora desta entrega.

## Fora do Contas, mas impacta o fluxo

- O Serviço de Notificações e a fila da ADR-0012 existem; o caminho `queue` depende de broker real para entrega fora de dev/testes.
- A revogação de JWTs após a troca de senha depende de coordenação com o API Gateway (ADR-0007).
- O remetente (`MAIL_FROM_EMAIL` e `MAIL_FROM_NAME`) e o SMTP são responsabilidade do Serviço de Notificações.

## Já implementado

- Cadastro de `COMMON` e `LAWYER` com bcrypt e política forte de senha (8–72 caracteres, maiúscula, minúscula, número e símbolo).
- Normalização de e-mail e verificação de duplicidade local de e-mail e CPF.
- Login com resposta `200`, JWT HS256 com `jti`, `exp` e claim `name` (além de `sub`, `email` e `type`), e dados da conta sem expor senha ou hash.
- Recuperação de senha com solicitação `202` e confirmação `200`; `400` para token inválido/expirado e `422` para senha fraca.
- Token de reset aleatório de 32 bytes, armazenado apenas como hash SHA-256, com TTL de 1 hora e uso único.
- Invalidação do token anterior ao solicitar um novo link.
- Resposta genérica para e-mail inexistente e tolerância a falha do notifier.
- Notificador escolhido por `QUEUE_PROVIDER`: `memory` imprime a mensagem no console; `rabbitmq` e `filesystem` publicam via `EmailQueuePublisher`. Ambos usam `buildPasswordResetMessage`. `memory` é bloqueado em produção.
- Filtro global mapeando erros de domínio para `400`, `401`, `409` e `422`.
- CORS configurável por `FRONTEND_URL` e carregamento de `.env.global.dev` com sobrescrita por `.env.local.dev`.
- Testes unitários dos casos de uso e da infraestrutura de reset, além de e2e de cadastro, login, recuperação de senha e publicação na fila em memória (incluindo falha de publicação neutra).

## Ordem sugerida

1. Persistência real de contas e dos tokens de reset, com consumo atômico.
2. Rate limiting e revogação de JWTs após troca de senha.
3. Verificação externa de e-mail/CPF (o proxy no gateway e as páginas do web já existem).
4. Retry/backoff e idempotência do envio por fila, além de observabilidade.
5. Health check, CORS múltiplo, OpenAPI e lacunas de teste.
