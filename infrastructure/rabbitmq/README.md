# RabbitMQ — fila de e-mail (ADR-0012)

Configuração e demonstração da fila usada pelo Serviço de Notificações. A topologia é **declarada pelo código** (`@veridit/messaging`), então não é necessário criar exchange, fila ou bindings manualmente.

## Topologia

| Item               | Padrão                                                | Observação                               |
| ------------------ | ----------------------------------------------------- | ---------------------------------------- |
| Exchange           | `veridit.notifications`                               | `topic`, durável                         |
| Routing key        | `email.requested`                                     | Binding da fila principal                |
| Fila               | `notifications.email`                                 | Durável                                  |
| DLX                | `veridit.notifications.dlx`                           | `topic`, durável (`${exchange}.dlx`)     |
| DLQ                | `notifications.email.dlq`                             | Durável (`${queue}.dlq`)                 |
| Routing key da DLQ | `email.requested.dead`                                | Binding da DLQ (`${routingKey}.dead`)    |
| Args da fila       | `x-dead-letter-exchange`, `x-dead-letter-routing-key` | Apontam para a DLX e a routing key acima |

A fila principal é criada **já com** os argumentos de dead-letter. RabbitMQ não permite alterar argumentos de uma fila existente: se `notifications.email` já existir em um broker antigo sem DLX, apague a fila uma única vez. Caso contrário o primeiro boot falha com `PRECONDITION_FAILED`.

Mensagens rejeitadas com `nack(msg, false, false)` (payload inválido ou falha no envio) vão para a DLQ. Retry com backoff, idempotência e reprocessamento automático da DLQ ainda não existem — ver [`apps/notifications/PENDING.md`](../../apps/notifications/PENDING.md).

## Quem publica hoje

| Produtor                             | Evento                                        | Configuração                                      |
| ------------------------------------ | --------------------------------------------- | ------------------------------------------------- |
| Créditos                             | Confirmação de compra no webhook de pagamento | `QUEUE_PROVIDER=rabbitmq` no `.env` da raiz       |
| Contas                               | Reset de senha                                | `QUEUE_PROVIDER=rabbitmq`                         |
| Captura                              | Conclusão de gravação ou captura de tela      | `buildCaptureEmail` + `EmailQueuePublisher`       |
| Smoke (`scripts/rabbitmq-smoke.mjs`) | Mensagem de exemplo para validar a topologia  | `QUEUE_PROVIDER=rabbitmq`                         |

O Serviço de Contas publica o reset de senha com `QUEUE_PROVIDER=rabbitmq`; com `memory` ele apenas imprime a mensagem no console. Créditos sempre publica quando confirma um pagamento.

## Variáveis

```env
QUEUE_PROVIDER=rabbitmq
RABBITMQ_URL=amqps://usuario:senha@host/vhost
RABBITMQ_EMAIL_EXCHANGE=veridit.notifications
RABBITMQ_EMAIL_QUEUE=notifications.email
RABBITMQ_EMAIL_ROUTING_KEY=email.requested
RABBITMQ_PREFETCH=1
```

- `memory` é o padrão de desenvolvimento/testes, mas **descarta as mensagens** (o adaptador só as guarda em memória e avisa no log).
- `memory` com `NODE_ENV=production` falha no boot.
- `rabbitmq` exige `RABBITMQ_URL`.
- Os nomes de exchange, fila e routing key podem ser trocados; DLX, DLQ e routing key da DLQ são derivados automaticamente.
- `RABBITMQ_PREFETCH` deve ser um inteiro positivo (padrão `1`).

## Opção recomendada: CloudAMQP (sem Docker)

O plano free **Little Lemur** oferece RabbitMQ gerenciado, sem cartão:

- 1 milhão de mensagens/mês;
- 20 conexões;
- 100 filas;
- 10 mil mensagens enfileiradas;
- URL `amqps://usuario:senha@host/vhost`.

Passos:

1. Crie uma conta em `customer.cloudamqp.com`.
2. **Create New Instance** → RabbitMQ → **Little Lemur**.
3. Copie a **AMQP URL**.
4. Preencha `RABBITMQ_URL` e `QUEUE_PROVIDER=rabbitmq` no `.env` da raiz.
5. Abra o management UI para acompanhar exchanges, filas e mensagens.

Limitações: sem SLA, voltado a desenvolvimento; filas ociosas por 28 dias e instâncias sem tráfego por 2 meses podem ser removidas. Para o trabalho, é suficiente.

## Alternativa local (sem Docker)

```powershell
choco install rabbitmq
```

O pacote instala o Erlang como dependência e habilita o management plugin. Depois use:

```env
RABBITMQ_URL=amqp://guest:guest@localhost:5672
```

É mais pesado e exige admin, mas não usa Docker.

## Demonstração ponta a ponta

Com `RABBITMQ_URL` e `QUEUE_PROVIDER=rabbitmq` definidos no `.env` da raiz:

```bash
pnpm build:packages

# terminal 1 — SMTP local com UI em http://127.0.0.1:1080
pnpm --filter notifications mail:dev

# terminal 2 — consome a fila e envia por SMTP
pnpm --filter notifications start:dev

# terminal 3 — publica a mensagem de exemplo
node --env-file=.env.global.dev scripts/rabbitmq-smoke.mjs

# exercita a DLQ: o consumer rejeita o payload e a mensagem cai em notifications.email.dlq
node --env-file=.env.global.dev scripts/rabbitmq-smoke.mjs --invalid
```

Em vez do smoke, o terminal 3 pode subir um produtor real.

**Contas (reset de senha)** — exige `QUEUE_PROVIDER=rabbitmq` (ou `filesystem`):

```bash
pnpm --filter accounts start:dev

curl -X POST http://localhost:3001/auth/forgot-password \
  -H "Content-Type: application/json" \
  -d '{"email":"joao@example.com"}'
```

**Créditos (confirmação de compra)** — crie a compra, copie o `externalId` embutido no `checkoutUrl` e envie o webhook:

```bash
pnpm --filter credits start:dev

curl -X POST http://localhost:3003/credits/purchases \
  -H "Content-Type: application/json" \
  -H "X-User-Id: demo-user" \
  -d '{
    "packageId":"pkg-basic",
    "paymentProvider":"mercadopago",
    "billingData":{
      "fullName":"João da Silva",
      "email":"joao@example.com",
      "phone":"11999999999",
      "cpf":"12345678909",
      "zipCode":"01001000",
      "address":"Rua Exemplo",
      "number":"100",
      "neighborhood":"Centro",
      "city":"São Paulo",
      "state":"SP"
    }
  }'

# use o externalId que aparece no checkoutUrl retornado (https://.../mock/mp-<uuid>)
curl -X POST http://localhost:3003/credits/webhooks/payment \
  -H "Content-Type: application/json" \
  -d '{"externalId":"mp-<uuid>"}'
```

Conferências:

- o e-mail aparece em `http://127.0.0.1:1080`;
- a exchange, a fila e o consumo aparecem no management UI do CloudAMQP (ou em `http://localhost:15672` no RabbitMQ local);
- após o `--invalid`, a mensagem aparece em `notifications.email.dlq`.

Em Windows, se preferir exportar a URL só para o comando:

```powershell
$env:RABBITMQ_URL="amqps://..."; $env:QUEUE_PROVIDER="rabbitmq"
node scripts/rabbitmq-smoke.mjs
```

## Teste de integração

O teste opt-in publica e consome com nomes únicos por execução, valida o `ack` e a DLQ, e apaga a topologia no final:

```bash
RABBITMQ_URL=amqps://... pnpm --filter notifications test:integration
```

Sem `RABBITMQ_URL`, o suite de RabbitMQ é ignorado e apenas o teste de MailDev roda.

## Solução de problemas

| Sintoma                                                           | Causa provável                    | Ação                                                        |
| ----------------------------------------------------------------- | --------------------------------- | ----------------------------------------------------------- |
| `PRECONDITION_FAILED - inequivalent arg 'x-dead-letter-exchange'` | Fila já existia sem DLX           | Apague `notifications.email` uma vez no management UI       |
| `RABBITMQ_URL é obrigatória`                                      | `QUEUE_PROVIDER=rabbitmq` sem URL | Preencha `RABBITMQ_URL`                                     |
| E-mails não chegam com `memory`                                   | Fila em memória não entrega       | Use `rabbitmq` para demo/produção                           |
| `ECONNREFUSED`                                                    | Broker local parado ou URL errada | Suba o RabbitMQ/CloudAMQP e confira a URL                   |
| Nada na DLQ após `--invalid`                                      | Consumer não está rodando         | Suba o Serviço de Notificações para ele rejeitar a mensagem |
