# Pendências — Serviço de Notificações

Esta fase entrega **somente o consumo e o envio** de e-mails. As integrações abaixo estão fora do escopo atual e são necessárias para o serviço operar de ponta a ponta em produção.

## 1. Produtores reais

Nenhum serviço publica na fila de notificações nesta fase.

- **Créditos** (`apps/credits`): já possui a porta `EmailQueuePublisher` e publica `email.requested`, mas o módulo registra o `InMemoryEmailQueuePublisher`. O formato atual (`EmailRequestMessage`) é `{ type, userId, purchaseId, ... }`, diferente do contrato `Message` (`{ name, email, subject, content }`). É preciso alinhar o payload e trocar para o publisher RabbitMQ.
- **Contas** (`apps/accounts`): o reset de senha envia e-mail diretamente pelo `BrevoPasswordResetNotifier`/`ConsolePasswordResetNotifier`. Deve passar a publicar na fila e delegar o envio a este serviço.
- **Captura** (`apps/capture`): ainda não implementada; deverá publicar os e-mails de conclusão/falha de captura.

Enquanto isso, o `MockMessageConsumer` só entrega mensagens dentro do próprio processo (via `deliver`) e o `RabbitMQConsumer` não tem nada para consumir. O único produtor executável nesta fase é o smoke [`scripts/rabbitmq-smoke.mjs`](../../scripts/rabbitmq-smoke.mjs).

## 2. Broker RabbitMQ

- A topologia é declarada pelo código (`declareEmailQueueTopology` em `@veridit/messaging`): exchange `topic` durável, fila com `x-dead-letter-*`, DLX, DLQ e bindings. Não há broker provisionado no repositório.
- Para demonstração/desenvolvimento, use o plano free do CloudAMQP ou um RabbitMQ local. Passo a passo em [`infrastructure/rabbitmq/README.md`](../../infrastructure/rabbitmq/README.md).
- O smoke `scripts/rabbitmq-smoke.mjs` valida publish → fila → consumer; `--invalid` publica um payload incompleto para exercitar a DLQ.
- Se a fila `notifications.email` já existir no broker sem os argumentos de DLX, apague-a uma vez antes do primeiro boot (`PRECONDITION_FAILED`).
- O publisher RabbitMQ do Créditos continua com nomes inconsistentes (`veridit.notifications.js`/`email.requested.js`) e payload diferente; a migração fica para a etapa do producer.

## 3. Resiliência da fila

- **Dead-letter queue (DLQ)**: implementada em `notifications.email.dlq`. Payload inválido ou falha no envio é rejeitado com `nack(msg, false, false)` e fica disponível na DLQ para inspeção manual.
- **Reprocessamento da DLQ**: não há ferramenta para reinserir mensagens da DLQ na fila principal.
- **Retry com backoff**: não há tentativas; a primeira falha descarta a mensagem da fila principal (ela vai para a DLQ).
- **Idempotência**: o publisher gera `messageId` AMQP, mas o consumer não deduplica. Uma reentrega pode gerar e-mail repetido.
- **Reconexão automática**: o `RabbitMQConsumer` não reconecta se a conexão cair; é preciso reiniciar o serviço.
- **Prefetch/concorrência**: configurável por `RABBITMQ_PREFETCH` (padrão `1`), mas cada consumer ainda processa uma mensagem por vez na prática.

## 4. Segurança do conteúdo

- O campo `content` é tratado como **HTML confiável** e inserido sem escape. Os produtores são responsáveis por escapar qualquer dado de usuário antes de compor o HTML. Isso precisa ser reforçado (ou o contrato precisa mudar para dados + template no renderer).

## 5. Provedor de e-mail real

- O adapter é Nodemailer/SMTP genérico; em produção deve apontar para o Brevo (`SMTP_HOST=smtp-relay.brevo.com`, `SMTP_PORT=587`, `SMTP_USER`, `SMTP_PASS`).
- Não há teste real contra o Brevo: a integração atual usa MailDev.
- Não há tratamento de bounce, spam ou limites de envio do provedor.

## 6. Contrato compartilhado

- O contrato `Message`, a validação (`parseMessage`/`InvalidMessageError`) e os builders de e-mail vivem em `@veridit/contracts`. Configuração de fila, topologia e publishers ficam em `@veridit/messaging`; o Serviço de Notificações consome ambos via `workspace:*`.
- Ainda falta migrar o `EmailRequestMessage` do Créditos para o contrato `Message` e o envio direto do Contas para a fila.
- `EmailMessage` (saída do renderer, com `html`) continua local em `apps/notifications`.
