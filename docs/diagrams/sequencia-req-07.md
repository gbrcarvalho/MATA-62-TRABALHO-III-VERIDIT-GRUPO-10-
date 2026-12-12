# Diagrama de sequência — REQ 07: Confirmar pagamento por e-mail

```mermaid
sequenceDiagram
    autonumber
    participant Provedor as Provedor de Pagamento
    participant C as CreditsController
    participant S as ConfirmPaymentService
    participant PR as PurchaseRepository
    participant BAL as CreditBalanceRepository
    participant B as buildPurchaseConfirmationMessage (@veridit/contracts)
    participant Q as EmailQueuePublisher
    participant N as Notifications (consumer)
    participant SMTP as Servidor SMTP
    actor Comprador

    Provedor->>C: POST /credits/webhooks/payment { externalId }
    C->>S: execute(externalId)
    S->>PR: save(purchase PAID)
    S->>BAL: save(balance)
    S->>B: buildPurchaseConfirmationMessage(purchase, pacote)
    B-->>S: Message{name, email, subject, content}
    S->>Q: publish(Message)
    alt Publicação falha
        Q-->>S: erro
        S->>S: log warn e segue
    else Publicação ok
        Q-->>S: mensagem publicada
        Q-->>N: entrega da mensagem (email.requested)
        N->>SMTP: envia e-mail de compra confirmada
        SMTP-->>Comprador: "Compra confirmada — pacote"
    end
    S-->>C: confirmação
    C-->>Provedor: 200 OK
```

> A publicação ocorre depois da persistência da compra e do saldo. Se a publicação falhar, o webhook continua respondendo `200`. A validação da origem do webhook está pendente (ver `apps/credits/PENDING.md`).
