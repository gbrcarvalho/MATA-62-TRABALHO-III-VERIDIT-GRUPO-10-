# Diagrama de sequência — REQ 06: Pagamento dos créditos

```mermaid
sequenceDiagram
    autonumber
    participant Provedor as Provedor de Pagamento
    participant C as CreditsController
    participant S as ConfirmPaymentService
    participant PR as PurchaseRepository
    participant PKG as CreditPackageRepository
    participant BAL as CreditBalanceRepository
    participant Q as EmailQueuePublisher

    Provedor->>C: POST /credits/webhooks/payment { externalId }
    C->>S: execute(externalId)
    S->>PR: findByProviderReference(externalId)
    PR-->>S: Purchase ou null
    alt Compra não encontrada
        S-->>C: PurchaseNotFound
        C-->>Provedor: 404 Not Found
    else Compra encontrada
        alt Compra já está PAID
            S-->>C: retorno sem alterações (idempotência)
            C-->>Provedor: 200 OK
        else Compra está PENDING
            S->>PKG: findById(purchase.packageId)
            PKG-->>S: CreditPackage ou null
            alt Pacote não encontrado
                S-->>C: PurchaseNotFound
                C-->>Provedor: 404 Not Found
            else Pacote encontrado
                S->>BAL: findOrCreate(purchase.userId)
                BAL-->>S: CreditBalance
                S->>S: balance.credit(creditPackage.creditAmount)
                S->>S: purchase.markAsPaid(now)
                S->>PR: save(purchase)
                PR-->>S: Purchase atualizada
                S->>BAL: save(balance)
                BAL-->>S: Saldo atualizado
                S->>S: buildPurchaseConfirmationMessage(purchase, package)
                S->>Q: publish(Message{name,email,subject,content})
                alt Publicação falha
                    S->>S: log warn e segue
                else Publicação ok
                    Q-->>S: mensagem publicada
                end
                S-->>C: confirmação
                C-->>Provedor: 200 OK
            end
        end
    end
```

> O endpoint responde `200` (`@HttpCode(HttpStatus.OK)`). A publicação na fila ocorre após a persistência da compra e do saldo e usa `buildPurchaseConfirmationMessage` + o contrato `Message`. Se a publicação falhar, o serviço registra `warn` e a resposta continua `200`: o pagamento já foi confirmado e não é desfeito. Com `QUEUE_PROVIDER=memory`, a mensagem fica em memória e não é entregue; com `rabbitmq`, é publicada na exchange `veridit.notifications`. Retry/backoff e idempotência de entrega ficam para a Etapa E.
