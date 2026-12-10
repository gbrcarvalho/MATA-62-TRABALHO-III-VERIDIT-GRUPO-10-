# Pendências — Serviço de Notificações

Esta fase entrega **consumo e envio** de e-mails, com Créditos e Contas já publicando na fila. As integrações abaixo continuam fora do escopo e são necessárias para operar de ponta a ponta em produção.

## 1. Captura como produtora futura

- **Captura** (`apps/capture`): ainda não implementada; deverá publicar os e-mails de conclusão/falha de captura.
- Créditos (confirmação de compra) e Contas (reset de senha com `MAIL_PROVIDER=queue`) já publicam o contrato `Message` via `@veridit/contracts` + `@veridit/messaging`.
- O smoke [`scripts/rabbitmq-smoke.mjs`](../../scripts/rabbitmq-smoke.mjs) continua disponível para validar publish → fila → consumer sem depender dos apps.

## 2. Broker RabbitMQ

- A topologia é declarada pelo código (`declareEmailQueueTopology` em `@veridit/messaging`): exchange `topic` durável, fila com `x-dead-letter-*`, DLX, DLQ e bindings. Não há broker provisionado no repositório.
- Para demonstração/desenvolvimento, use o plano free do CloudAMQP ou um RabbitMQ local. Passo a passo em [`infrastructure/rabbitmq/README.md`](../../infrastructure/rabbitmq/README.md).
- O smoke `scripts/rabbitmq-smoke.mjs` valida publish → fila → consumer; `--invalid` publica um payload incompleto para exercitar a DLQ.
- Se a fila `notifications.email` já existir no broker sem os argumentos de DLX, apague-a uma vez antes do primeiro boot (`PRECONDITION_FAILED`).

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
- `EmailMessage` (saída do renderer, com `html`) continua local em `apps/notifications`.

## 7. Provider `filesystem` (spool local)

- Existe para demonstração sem broker: Contas/Créditos gravam JSON em `new/` e o Notifications move os arquivos entre `new/`, `processing/`, `done/` e `failed/`.
- **Um consumer por `QUEUE_DIRECTORY`**: o boot devolve `processing/` para `new/` e, com dois processos no mesmo diretório, um poderia roubar a mensagem em voo do outro.
- **Mesma máquina apenas**: o spool não é compartilhado entre hosts e `QUEUE_PROVIDER=filesystem` é bloqueado com `NODE_ENV=production` (o diretório contém dados pessoais).
- **Sem retry**: falha de envio ou payload inválido fica em `failed/`; não há reprocessamento automático.
- **Duplicidade após crash**: cair entre o envio e o `rename` para `done/` pode reenviar o e-mail. Idempotência fica para a Etapa E.
- **Sem retenção**: `done/` e `failed/` crescem até limpeza manual; não há interface para inspecionar o spool.
