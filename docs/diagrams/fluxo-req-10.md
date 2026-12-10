# Fluxo — REQ 10: Confirmar gravação por e-mail

```mermaid
flowchart TD
    A([Início]) --> B["Captura de vídeo chega a COMPLETED (REQ 09)"]
    B --> C["Monta a mensagem com buildCaptureCompletedMessage (@veridit/contracts)"]
    C --> D["Escapa título, URL, nome e identificadores no HTML"]
    D --> E["Assunto: Gravação concluída — título"]
    E --> F["Publica no EmailQueuePublisher (QUEUE_PROVIDER)"]
    F --> G{"Publicação confirmada?"}
    G -- "Sim" --> H["Evento EMAIL_QUEUED"]
    G -- "Não" --> I["Evento ERROR; a conclusão não é revertida"]
    H --> J["Consumidor do Serviço de Notificações recebe a mensagem"]
    J --> K{"Mensagem válida (parseMessage)?"}
    K -- "Não" --> L["Mensagem rejeitada pelo consumidor"]
    K -- "Sim" --> M["Envia por SMTP (MailDev ou Brevo)"]
    M --> N([Usuário recebe a confirmação])
    I --> O([Fim sem e-mail; captura concluída])
    L --> O
```

> A publicação é best-effort (ADR-012): falha da fila nunca bloqueia nem reverte a captura. Retry e DLQ são responsabilidade da fila e do Serviço de Notificações.
