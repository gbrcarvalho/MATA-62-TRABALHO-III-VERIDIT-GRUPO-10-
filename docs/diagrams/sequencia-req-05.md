# Diagrama de sequência — REQ 05: Compra de créditos

O API Gateway aparece para mostrar de onde vem o `X-User-Id`, mas ainda não faz parte da implementação.

```mermaid
sequenceDiagram
    autonumber
    actor Cliente
    participant G as API Gateway
    participant C as CreditsController
    participant S as CreatePurchaseService
    participant PKG as CreditPackageRepository
    participant PR as PurchaseRepository
    participant PAY as PaymentGateway (InMemoryPaymentGateway)

    Cliente->>G: POST /credits/purchases (packageId, billingData, paymentProvider)
    G->>G: Valida JWT, extrai userId e injeta X-User-Id
    alt JWT inválido ou ausente
        G-->>Cliente: 401 Unauthorized
    else JWT válido
        G->>C: POST /credits/purchases com X-User-Id
        alt X-User-Id ausente
            C-->>G: 401 Unauthorized
            G-->>Cliente: 401 Unauthorized
        else X-User-Id presente
            C->>C: requireUserId e ValidationPipe valida CreatePurchaseInputDto
            alt Campos inválidos
                C-->>G: 400 Bad Request
                G-->>Cliente: 400 Bad Request
            else Campos válidos
                C->>S: execute(userId, packageId, billingData, paymentProvider)
                S->>PKG: findById(packageId)
                PKG-->>S: CreditPackage ou null
                alt Pacote não encontrado
                    S-->>C: PackageNotFound
                    C-->>G: 404 Not Found
                    G-->>Cliente: 404 Not Found
                else Pacote encontrado
                    S->>S: new Purchase(status = PENDING)
                    S->>PR: save(purchase)
                    PR-->>S: Purchase criada
                    S->>S: amount = pkg.totalPrice()
                    alt paymentProvider = pix
                        S->>PAY: initiatePixPayment(purchase, amount)
                        PAY-->>S: PixPaymentResult{qrCode, pixKey, externalId}
                    else paymentProvider = mercadopago
                        S->>PAY: initiateMercadoPagoCheckout(purchase, amount)
                        PAY-->>S: MercadoPagoResult{checkoutUrl, externalId}
                    end
                    S->>S: purchase.providerReference = externalId
                    S->>PR: save(purchase)
                    PR-->>S: Purchase atualizada
                    S-->>C: CreatePurchaseResult
                    C-->>G: 201 Created (CreatePurchaseResponseDto)
                    G-->>Cliente: 201 Created com qrCode/pixKey ou checkoutUrl
                end
            end
        end
    end
```

> O `PaymentGateway` é uma porta de domínio. A implementação atual é `InMemoryPaymentGateway`, que devolve dados simulados de Pix e Mercado Pago. A integração real com o Mercado Pago está prevista na Task 15.
