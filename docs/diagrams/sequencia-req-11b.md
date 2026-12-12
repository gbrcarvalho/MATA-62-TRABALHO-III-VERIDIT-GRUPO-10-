# Diagrama de sequência — REQ 11b: Confirmar captura de tela por e-mail

```mermaid
sequenceDiagram
    autonumber
    participant CP as CompleteCaptureService
    participant B as buildCaptureEmail (@veridit/contracts)
    participant Q as EmailQueuePublisher
    participant N as Notifications (consumer)
    participant SMTP as Servidor SMTP
    actor Usuario

    CP->>B: buildCaptureEmail(captura COMPLETED)
    B-->>CP: Message{name, email, subject, content}
    CP->>Q: publish(Message)
    alt Publicação falha
        Q-->>CP: erro
        CP->>CP: adiciona evento ERROR e segue
    else Publicação ok
        Q-->>CP: mensagem enfileirada
        CP->>CP: adiciona evento EMAIL_QUEUED
        Q-->>N: entrega da mensagem (email.requested)
        N->>SMTP: envia e-mail
        SMTP-->>Usuario: "Gravação/captura concluída"
    end
```

> A captura já está `COMPLETED` quando o e-mail é publicado, então uma falha aqui não desfaz a captura. Com `QUEUE_PROVIDER=memory` a mensagem não é entregue; com `rabbitmq` ou `filesystem`, o Serviço de Notificações envia por SMTP.
