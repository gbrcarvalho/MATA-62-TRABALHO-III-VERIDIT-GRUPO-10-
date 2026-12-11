# Fluxo — REQ 11b: Confirmar captura de tela por e-mail

```mermaid
flowchart TD
    A([Início]) --> B["Captura SCREENSHOT em fase final (REQ 11a)"]
    B --> C["Monta a mensagem de captura concluída (buildCaptureEmail)"]
    C --> D{"Publica na fila de e-mail?"}
    D -- "Sucesso" --> E["Evento EMAIL_QUEUED na captura"]
    D -- "Falha" --> F["Evento ERROR: e-mail não enfileirado"]
    E --> G["Notifications consome a mensagem e envia por SMTP"]
    F --> H["Captura permanece COMPLETED; e-mail não é reenviado automaticamente"]
    G --> Z([Fim])
    H --> Z
```

> A publicação é best-effort: uma falha na fila registra o evento `ERROR` e não desfaz a captura, que já está `COMPLETED`. Retry e idempotência de entrega ficam para a Etapa E. O envio ocorre pelo Serviço de Notificações (ADR-012).
