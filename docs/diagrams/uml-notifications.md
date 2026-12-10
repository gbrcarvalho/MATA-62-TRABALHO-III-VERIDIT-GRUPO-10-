# Diagrama UML — Serviço de Notificações (ADR-0012)

```mermaid
classDiagram
    direction TB

    class AppModule {
        +imports: NotificationsModule
        +controllers: HealthController
    }

    class NotificationsModule {
        -notificationsConfig: NotificationsConfig
        -messageConsumerProvider
    }

    class HealthController {
        +check() status
    }

    class MessageConsumerLifecycle {
        -consumer: MessageConsumer
        -sendEmailService: SendEmailService
        +onApplicationBootstrap() void
        +onApplicationShutdown() void
    }

    class SendEmailService {
        -renderer: EmailRenderer
        -sender: EmailSender
        +execute(message) void
    }

    class Message {
        <<type>>
        +name: string
        +email: string
        +subject: string
        +content: string
    }

    class EmailMessage {
        <<type>>
        +name: string
        +email: string
        +subject: string
        +html: string
    }

    class MessageHandler {
        <<type>>
        +message: Message
    }

    class MessageConsumer {
        <<abstract>>
        #handler: MessageHandler
        +start(handler) void
        +stop() void
        #onMessage(message) void
    }

    class EmailRenderer {
        <<abstract>>
        +render(message) EmailMessage
    }

    class EmailSender {
        <<abstract>>
        +send(message) void
    }

    class MockMessageConsumer {
        +start(handler) void
        +stop() void
        +deliver(message) void
    }

    class RabbitMQConsumer {
        -connection: ChannelModel
        -channel: Channel
        +start(handler) void
        +stop() void
        -handleDelivery(message) void
    }

    class HtmlEmailRenderer {
        +render(message) EmailMessage
        -buildHtml(message) string
    }

    class NodemailerEmailSender {
        -transporter: Transporter
        -mail: MailConfig
        +send(message) void
    }

    class EmailQueuePublisher {
        <<abstract>>
        +publish(message) void
        +close() void
    }

    class CreditsProducer {
        +publishPurchaseConfirmation() void
    }

    class AccountsProducer {
        +publishPasswordReset() void
    }

    class CaptureProducer {
        <<futuro>>
    }

    class NotificationsConfig {
        <<type>>
        +queue: EmailQueueConfig
        +mail: MailConfig
    }

    class EmailQueueConfig {
        <<type>>
        +provider: QueueProvider
        +rabbitmqUrl?: string
        +exchange: string
        +queue: string
        +routingKey: string
        +prefetch: number
        +deadLetterExchange: string
        +deadLetterQueue: string
        +deadLetterRoutingKey: string
    }

    class MailConfig {
        <<type>>
        +host: string
        +port: number
        +secure: boolean
        +user?: string
        +pass?: string
        +fromEmail: string
        +fromName: string
    }

    class QueueProvider {
        <<type>>
        memory
        rabbitmq
    }

    class InvalidMessageError {
        <<exception>>
    }

    class parseMessage {
        <<function>>
        +parseMessage(raw) Message
    }

    class declareEmailQueueTopology {
        <<function>>
        +declareEmailQueueTopology(channel, config) void
    }

    AppModule --> NotificationsModule
    AppModule --> HealthController

    NotificationsModule --> SendEmailService
    NotificationsModule --> MessageConsumerLifecycle
    NotificationsModule --> MessageConsumer : seleciona por QUEUE_PROVIDER
    NotificationsModule --> EmailRenderer
    NotificationsModule --> EmailSender
    NotificationsModule --> NotificationsConfig

    MessageConsumerLifecycle --> MessageConsumer : inicia e encerra
    MessageConsumerLifecycle --> SendEmailService : handler

    SendEmailService --> EmailRenderer
    SendEmailService --> EmailSender
    EmailRenderer ..> EmailMessage : devolve
    EmailSender ..> EmailMessage : envia

    MessageConsumer ..> Message : consome
    EmailRenderer ..> Message : recebe
    MessageHandler ..> Message

    MockMessageConsumer --|> MessageConsumer : implementa
    RabbitMQConsumer --|> MessageConsumer : implementa
    HtmlEmailRenderer --|> EmailRenderer : implementa
    NodemailerEmailSender --|> EmailSender : implementa

    RabbitMQConsumer ..> parseMessage : valida payload
    RabbitMQConsumer ..> declareEmailQueueTopology : declara exchange, fila, DLX e DLQ
    RabbitMQConsumer ..> InvalidMessageError : lança
    parseMessage ..> Message : devolve

    NotificationsConfig --> EmailQueueConfig
    NotificationsConfig --> MailConfig
    EmailQueueConfig --> QueueProvider

    CreditsProducer --> EmailQueuePublisher : publica compra
    AccountsProducer --> EmailQueuePublisher : publica reset
    CaptureProducer -.-> EmailQueuePublisher : futuro
    EmailQueuePublisher ..> Message : publica
    CreditsProducer ..> Message
    AccountsProducer ..> Message
    MessageConsumer ..> EmailQueuePublisher : mesmo contrato da fila
```

## Observações

1. O `MessageConsumerLifecycle` implementa `OnApplicationBootstrap` e `OnApplicationShutdown`. Ele inicia o consumidor no boot (`consumer.start(handler)`) e o encerra no shutdown (`consumer.stop()`), sem acoplar o ciclo de vida do Nest a uma implementação concreta.
2. O `NotificationsModule` escolhe o consumidor por `queue.provider`: `MockMessageConsumer` para `memory` e `RabbitMQConsumer` para `rabbitmq`. As portas são injetadas pelo próprio tipo abstrato.
3. O `SendEmailService` renderiza antes de enviar. Se o `EmailSender` falhar, o erro sobe para o consumidor, que decide `ack`/`nack`.
4. O `RabbitMQConsumer` declara a topologia com `declareEmailQueueTopology`, valida o JSON com `parseMessage`, faz `ack` no sucesso e `nack(msg, false, false)` no erro. Como a fila principal tem DLX, a mensagem rejeitada vai para `notifications.email.dlq`.
5. O `MockMessageConsumer` expõe `deliver` apenas para desenvolvimento e testes; ele não é parte do contrato `MessageConsumer`.
6. `content` é HTML confiável: o `HtmlEmailRenderer` insere o conteúdo sem escape e escapa apenas `name`, `email` e `subject` no layout.
7. Os tipos `Message`, `parseMessage` e `InvalidMessageError` vêm de `@veridit/contracts`; a configuração da fila, a topologia e os publishers vêm de `@veridit/messaging`. O Serviço de Notificações consome esses pacotes via `workspace:*`.
8. Os produtores atuais são Créditos (confirmação de compra) e Contas (reset de senha com `MAIL_PROVIDER=queue`); a Captura publicará no futuro. Ambos usam `buildPurchaseConfirmationMessage`/`buildPasswordResetMessage` e `EmailQueuePublisher`. Ainda não há retry com backoff, idempotência nem reconexão automática. A DLQ existe, mas não há reprocessamento automático. Ver `apps/notifications/PENDING.md`.
