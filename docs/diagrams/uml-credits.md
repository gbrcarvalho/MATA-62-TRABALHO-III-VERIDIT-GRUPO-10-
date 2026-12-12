# Diagrama UML — Serviço de Créditos e Pagamentos (REQ 05 e REQ 06)

```mermaid
classDiagram
    direction TB

    class CreditsController {
        +getPackages(userId) PackageDto
        +createPurchaseHandler(userId, body) CreatePurchaseResponseDto
        +getPurchases(userId) PurchaseListItemDto
        +webhookPayment(body) void
        +getBalanceHandler(userId) CreditBalanceDto
        +createReservation(userId) reservationId
        +commitReservationHandler(userId, id) void
        +releaseReservationHandler(userId, id) void
        -requireUserId(userId) string
    }

    class CreatePurchaseService {
        +execute(userId, packageId, billingData, paymentProvider) CreatePurchaseResult
    }

    class ConfirmPaymentService {
        +execute(externalId) void
    }

    class ListPackagesService {
        +execute() CreditPackage
    }

    class GetBalanceService {
        +execute(userId) CreditBalance
    }

    class ListPurchasesService {
        +execute(userId) Purchase
    }

    class CreditPackage {
        +id: string
        +name: string
        +creditAmount: number
        +pricePerCredit: number
        +benefits: string
        +totalPrice() number
    }

    class Purchase {
        +id: string
        +userId: string
        +packageId: string
        +billingData: BillingData
        +status: PurchaseStatus
        +paymentProvider: PaymentProvider
        +createdAt: Date
        +providerReference?: string
        +paidAt?: Date
        +markAsPaid(paidAt) void
        +isPaid() boolean
    }

    class BillingData {
        <<interface>>
        +fullName: string
        +email: string
        +phone: string
        +cpf: string
        +zipCode: string
        +address: string
        +number: string
        +complement?: string
        +neighborhood: string
        +city: string
        +state: string
    }

    class PurchaseStatus {
        <<enumeration>>
        PENDING
        PAID
        CANCELLED
        EXPIRED
    }

    class PaymentProvider {
        <<type>>
        pix
        mercadopago
    }

    class CreditBalance {
        +userId: string
        +available: number
        +reserved: number
        +updatedAt: Date
        +credit(amount) void
        +reserve() void
        +releaseReservation() void
        +commitReservation() void
    }

    class CreditReservation {
        +id: string
        +userId: string
        +status: ReservationStatus
        +createdAt: Date
        +expiresAt: Date
        +committedAt?: Date
        +releasedAt?: Date
        +isSettled() boolean
        +isExpired(now) boolean
    }

    class ReservationStatus {
        <<enumeration>>
        RESERVED
        COMMITTED
        RELEASED
        EXPIRED
    }

    class CreatePurchaseResult {
        <<type>>
        +purchase: Purchase
        +checkoutUrl?: string
        +qrCode?: string
        +pixKey?: string
    }

    class PixPaymentResult {
        <<type>>
        +qrCode: string
        +pixKey: string
        +externalId: string
    }

    class MercadoPagoResult {
        <<type>>
        +checkoutUrl: string
        +externalId: string
    }

    class Message {
        <<type>>
        +name: string
        +email: string
        +subject: string
        +content: string
    }

    class buildPurchaseConfirmationMessage {
        <<function>>
        +buildPurchaseConfirmationMessage(input) Message
    }

    class CreditsModule {
        +emailQueuePublisher: EmailQueuePublisher
        +emailQueueLifecycle: EmailQueueLifecycle
    }

    class EmailQueueLifecycle {
        +onApplicationShutdown() void
    }

    class CreditPackageRepository {
        <<abstract>>
        +findAll() CreditPackage
        +findById(id) CreditPackage
    }

    class PurchaseRepository {
        <<abstract>>
        +save(purchase) Purchase
        +findById(id) Purchase
        +findByUserId(userId) Purchase
        +findByProviderReference(ref) Purchase
    }

    class PaymentGateway {
        <<abstract>>
        +initiatePixPayment(purchase, amount) PixPaymentResult
        +initiateMercadoPagoCheckout(purchase, amount) MercadoPagoResult
    }

    class CreditBalanceRepository {
        <<abstract>>
        +findByUserId(userId) CreditBalance
        +save(balance) CreditBalance
        +findOrCreate(userId) CreditBalance
    }

    class CreditReservationRepository {
        <<abstract>>
        +save(reservation) CreditReservation
        +findById(id) CreditReservation
        +findExpired(now) CreditReservation
    }

    class EmailQueuePublisher {
        <<abstract>>
        +publish(message) void
        +close() void
    }

    class InMemoryCreditPackageRepository {
        +findAll() CreditPackage
        +findById(id) CreditPackage
    }

    class InMemoryPurchaseRepository {
        +save(purchase) Purchase
        +findById(id) Purchase
        +findByUserId(userId) Purchase
        +findByProviderReference(ref) Purchase
    }

    class InMemoryPaymentGateway {
        +initiatePixPayment(purchase, amount) PixPaymentResult
        +initiateMercadoPagoCheckout(purchase, amount) MercadoPagoResult
        +simulateWebhook(externalId) void
        +isPaid(externalId) boolean
    }

    class InMemoryCreditBalanceRepository {
        +findByUserId(userId) CreditBalance
        +save(balance) CreditBalance
        +findOrCreate(userId) CreditBalance
    }

    class InMemoryCreditReservationRepository {
        +save(reservation) CreditReservation
        +findById(id) CreditReservation
        +findExpired(now) CreditReservation
    }

    class BillingDataDto {
        +fullName: string
        +email: string
        +phone: string
        +cpf: string
        +zipCode: string
        +address: string
        +number: string
        +complement?: string
        +neighborhood: string
        +city: string
        +state: string
    }

    class CreatePurchaseInputDto {
        +packageId: string
        +paymentProvider: PaymentProvider
        +billingData: BillingDataDto
    }

    class CreatePurchaseResponseDto {
        +id: string
        +status: string
        +paymentProvider: string
        +checkoutUrl?: string
        +qrCode?: string
        +pixKey?: string
        +fromResult(purchase, extra) CreatePurchaseResponseDto
    }

    class PackageDto {
        +id: string
        +name: string
        +creditAmount: number
        +pricePerCredit: number
        +totalPrice: number
        +benefits: string
        +fromEntity(pkg) PackageDto
    }

    class PurchaseListItemDto {
        +id: string
        +packageId: string
        +status: string
        +paymentProvider: string
        +createdAt: string
        +paidAt?: string
        +fromEntity(purchase) PurchaseListItemDto
    }

    class CreditBalanceDto {
        +userId: string
        +available: number
        +reserved: number
        +updatedAt: string
        +fromEntity(balance) CreditBalanceDto
    }

    class PackageNotFound {
        <<exception>>
    }

    class PurchaseNotFound {
        <<exception>>
    }

    class InvalidBillingData {
        <<exception>>
    }

    class CreditsExceptionFilter {
        +catch(exception, host) void
    }

    CreditsController --> ListPackagesService : usa
    CreditsController --> CreatePurchaseService : usa
    CreditsController --> ConfirmPaymentService : usa
    CreditsController --> GetBalanceService : usa
    CreditsController --> ListPurchasesService : usa
    CreditsController --> CreditsExceptionFilter : usa

    CreatePurchaseService --> CreditPackageRepository : busca pacote
    CreatePurchaseService --> PurchaseRepository : persiste compra
    CreatePurchaseService --> PaymentGateway : inicia cobrança
    CreatePurchaseService ..> Purchase : cria
    CreatePurchaseService ..> CreatePurchaseResult : devolve
    CreatePurchaseService ..> PackageNotFound : lança

    ConfirmPaymentService --> PurchaseRepository : busca e atualiza
    ConfirmPaymentService --> CreditPackageRepository : busca pacote
    ConfirmPaymentService --> CreditBalanceRepository : credita saldo
    ConfirmPaymentService --> EmailQueuePublisher : publica confirmação
    ConfirmPaymentService ..> buildPurchaseConfirmationMessage : monta mensagem
    ConfirmPaymentService ..> PurchaseNotFound : lança

    CreditsModule --> EmailQueuePublisher : seleciona por QUEUE_PROVIDER
    CreditsModule --> EmailQueueLifecycle : encerra conexão

    ListPackagesService --> CreditPackageRepository
    GetBalanceService --> CreditBalanceRepository
    ListPurchasesService --> PurchaseRepository

    Purchase --> BillingData
    Purchase --> PurchaseStatus
    Purchase --> PaymentProvider
    CreditReservation --> ReservationStatus

    PaymentGateway ..> PixPaymentResult : devolve
    PaymentGateway ..> MercadoPagoResult : devolve
    EmailQueuePublisher ..> Message : publica

    CreditsController ..> CreatePurchaseInputDto : recebe
    CreditsController ..> CreatePurchaseResponseDto : devolve
    CreditsController ..> PackageDto : devolve
    CreditsController ..> PurchaseListItemDto : devolve
    CreditsController ..> CreditBalanceDto : devolve
    CreatePurchaseInputDto --> BillingDataDto
    BillingDataDto ..> BillingData : valida
    CreatePurchaseResponseDto ..> Purchase : mapeia
    PackageDto ..> CreditPackage : mapeia
    PurchaseListItemDto ..> Purchase : mapeia
    CreditBalanceDto ..> CreditBalance : mapeia

    InMemoryCreditPackageRepository ..|> CreditPackageRepository : implementa
    InMemoryPurchaseRepository ..|> PurchaseRepository : implementa
    InMemoryPaymentGateway ..|> PaymentGateway : implementa
    InMemoryCreditBalanceRepository ..|> CreditBalanceRepository : implementa
    InMemoryCreditReservationRepository ..|> CreditReservationRepository : implementa

    CreditsExceptionFilter ..> PackageNotFound : mapeia para 404
    CreditsExceptionFilter ..> PurchaseNotFound : mapeia para 404
    CreditsExceptionFilter ..> InvalidBillingData : mapeia para 422
```

## Observações

1. **REQ 05** é implementado por `CreatePurchaseService`: ele busca o `CreditPackage`, cria a `Purchase` com status `PENDING`, inicia a cobrança na porta `PaymentGateway` conforme o `paymentProvider` e persiste o `providerReference` retornado pelo provedor.
2. **REQ 06** é implementado pelo webhook `POST /credits/webhooks/payment`, que chama `ConfirmPaymentService`: localiza a compra por `providerReference`, credita o saldo do usuário, marca a compra como `PAID`, persiste compra e saldo e, por fim, publica uma `Message` montada por `buildPurchaseConfirmationMessage` (de `@veridit/contracts`) via `EmailQueuePublisher` (de `@veridit/messaging`).
3. O Pix devolve `qrCode`, `pixKey` e `externalId`; o Mercado Pago devolve `checkoutUrl` e `externalId`. O adaptador atual é `InMemoryPaymentGateway`; a integração real com o Mercado Pago está prevista na Task 15.
4. A confirmação é idempotente: `Purchase.isPaid()` evita creditar novamente o saldo em chamadas duplicadas do webhook.
5. A persistência atual é em memória (`InMemory*Repository`). A migração para Prisma + PostgreSQL está prevista na Task 14.
6. O `EmailQueuePublisher` e a `Message` vêm de `@veridit/messaging` e `@veridit/contracts`. O `CreditsModule` escolhe a implementação por `QUEUE_PROVIDER`: `memory` (dev/testes, não entrega) ou `rabbitmq` (broker real, exchange `veridit.notifications`). A topologia é declarada pelo publisher.
7. O webhook não exige `X-User-Id`; a validação da assinatura do provedor ainda não está implementada e faz parte da Task 15.
8. O `CreditsExceptionFilter` converte erros de domínio em respostas HTTP: `PackageNotFound`/`PurchaseNotFound` em `404` e `InvalidBillingData` em `422`.
9. A falha ao publicar o e-mail é capturada e registrada como `warn`; o pagamento já foi confirmado e o webhook continua respondendo `200`.
10. Retry com backoff e idempotência de entrega ficam para a Etapa E. A entrega atual é best-effort.
