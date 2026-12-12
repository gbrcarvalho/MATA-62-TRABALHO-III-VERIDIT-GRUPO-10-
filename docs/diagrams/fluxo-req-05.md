# Fluxo — REQ 05: Compra de créditos

```mermaid
flowchart TD
    A([Início]) --> B["Cliente envia POST /credits/purchases"]
    B --> C{"Cabeçalho X-User-Id presente?"}
    C -- "Não" --> D[/"401 Não autenticado"/]
    D --> Z([Fim])
    C -- "Sim" --> E["ValidationPipe valida CreatePurchaseInputDto"]
    E --> F{"Dados válidos?"}
    F -- "Não" --> G[/"400 Bad Request"/]
    G --> Z
    F -- "Sim" --> H["CreatePurchaseService busca o pacote pelo packageId"]
    H --> I{"Pacote encontrado?"}
    I -- "Não" --> J[/"404 Pacote não encontrado"/]
    J --> Z
    I -- "Sim" --> K["Cria Purchase com status PENDING"]
    K --> L["Persiste a compra no PurchaseRepository"]
    L --> M["Calcula o valor total: creditAmount x pricePerCredit"]
    M --> N{"paymentProvider?"}
    N -- "pix" --> O["PaymentGateway.initiatePixPayment"]
    O --> P["Obtém qrCode, pixKey e externalId"]
    N -- "mercadopago" --> Q["PaymentGateway.initiateMercadoPagoCheckout"]
    Q --> R["Obtém checkoutUrl e externalId"]
    P --> S["Grava providerReference na Purchase e persiste novamente"]
    R --> S
    S --> T[/"201 Created com id, status, paymentProvider e dados do pagamento"/]
    T --> Z
```

> A compra é criada com status `PENDING` e só passa para `PAID` após a confirmação do pagamento pelo webhook (REQ 06). O valor total é calculado por `CreditPackage.totalPrice()`.
