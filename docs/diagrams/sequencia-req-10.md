# Diagrama de sequência — REQ 10: Confirmar gravação por e-mail

```mermaid
sequenceDiagram
    autonumber
    participant S as CompleteCaptureService
    participant B as buildCaptureCompletedMessage (contracts)
    participant Q as EmailQueuePublisher (messaging)
    participant MQ as Fila (RabbitMQ, filesystem ou memory)
    participant N as Serviço de Notificações
    participant SMTP as SMTP (MailDev/Brevo)
    actor U as Usuário

    S->>B: captura concluída (título, URL, datas, hash, recordId)
    B-->>S: Message { name, email, subject, content }
    S->>Q: publish(message)
    alt Publicação ok
        Q->>MQ: email.requested
        Q-->>S: ok
        S->>S: evento EMAIL_QUEUED
    else Fila indisponível
        Q-->>S: erro
        S->>S: evento ERROR (captura segue COMPLETED)
    end
    MQ->>N: entrega da mensagem
    N->>N: parseMessage e renderização do layout
    N->>SMTP: envio
    SMTP-->>U: e-mail de confirmação
```
