# Fluxo — REQ 07: Confirmar pagamento por e-mail

```mermaid
flowchart TD
    A([Início]) --> B["Pagamento confirmado pelo webhook (REQ 06)"]
    B --> C["Compra marcada como PAID e saldo creditado"]
    C --> D["Monta a mensagem de confirmação (buildPurchaseConfirmationMessage)"]
    D --> E{"Publica na fila de e-mail?"}
    E -- "Sucesso" --> F["Notifications consome a mensagem"]
    E -- "Falha" --> G["Log warn; pagamento não é desfeito"]
    F --> H["Renderiza o HTML e envia por SMTP ao comprador"]
    G --> Z([Fim])
    H --> Z
```

> O e-mail é enviado somente após a persistência da compra e do saldo. Uma falha de publicação não desfaz o pagamento e não é reenviada automaticamente; retry e idempotência ficam para a Etapa E. O envio depende do provider: `QUEUE_PROVIDER=memory` não entrega, enquanto `rabbitmq` e `filesystem` são consumidos pelo Serviço de Notificações.
