# UML — Serviço de Contas (Accounts)

```mermaid
classDiagram
    direction TB

    class AccountController {
        +create(dto: CreateAccountDto) AccountResponseDto
    }

    class AuthController {
        +login(dto: LoginDto) AuthResponseDto
    }

    class PasswordResetController {
        +forgotPassword(dto: ForgotPasswordDto) PasswordResetMessageResponse
        +resetPassword(dto: ResetPasswordDto) PasswordResetMessageResponse
    }

    class CreateAccountService {
        +execute(input: CreateAccountInput) Account
    }

    class LoginService {
        +execute(credentials: LoginCredentials) LoginResult
    }

    class RequestPasswordResetService {
        +execute(input: RequestPasswordResetInput) void
    }

    class ResetPasswordService {
        +execute(input: ResetPasswordInput) void
    }

    class Account {
        +id: string
        +name: string
        +email: string
        +passwordHash: string
        +cpf: string
        +type: AccountType
        +attributes: AccountAttributes
        +createdAt: Date
        +oab() string|null
    }

    class UserType {
        <<enumeration>>
        COMMON = 0
        LAWYER = 1
    }

    class AccountTypeDefinition {
        +name: AccountTypeName
        +code: AccountType
        +acceptedAttributes: string[]
        +validate(attributes) void
    }

    class AccountAttributes {
        <<type>>
        Readonly~Record~string, string|null~~
    }

    class CreateAccountDto {
        +name: string
        +email: string
        +password: string
        +cpf: string
        +oab?: string|null
        +type: AccountTypeName
    }

    class LoginDto {
        +email: string
        +password: string
    }

    class ForgotPasswordDto {
        +email: string
    }

    class ResetPasswordDto {
        +token: string
        +password: string
    }

    class AccountResponseDto {
        +id: string
        +name: string
        +email: string
        +cpf: string
        +oab: string|null
        +type: AccountType
        +createAt: Date
    }

    class AuthResponseDto {
        +accessToken: string
        +tokenType: string
        +expiresIn: number
        +accountResponseDto: AccountResponseDto
    }

    class PasswordResetMessageResponse {
        +message: string
    }

    class AccountRepository {
        <<abstract>>
        +findByEmail(email: string) Account
        +findByCpf(cpf: string) Account
        +findById(id: string) Account
        +create(account: Account) Account
        +updatePassword(id: string, passwordHash: string) void
    }

    class PasswordHasher {
        <<abstract>>
        +hash(password: string) string
        +compare(password: string, hash: string) boolean
    }

    class TokenGenerator {
        <<abstract>>
        +generate(data: TokenGenerationData) GeneratedToken
    }

    class PasswordResetTokenRepository {
        <<abstract>>
        +save(token: PasswordResetToken) void
        +findByTokenHash(tokenHash: string) PasswordResetToken
        +deleteByUserId(userId: string) void
    }

    class PasswordResetTokenGenerator {
        <<abstract>>
        +generate() GeneratedPasswordResetToken
        +hash(token: string) string
    }

    class PasswordResetNotifier {
        <<abstract>>
        +send(message: PasswordResetMessage) void
    }

    class JsonAccountRepository {
        +findByEmail(email: string) Account
        +findByCpf(cpf: string) Account
        +findById(id: string) Account
        +create(account: Account) Account
        +updatePassword(id: string, passwordHash: string) void
    }

    class BcryptPasswordHasher {
        +hash(password: string) string
        +compare(password: string, hash: string) boolean
    }

    class JwtTokenGeneratorService {
        +generate(data: TokenGenerationData) GeneratedToken
    }

    class InMemoryPasswordResetTokenRepository {
        +save(token: PasswordResetToken) void
        +findByTokenHash(tokenHash: string) PasswordResetToken
        +deleteByUserId(userId: string) void
    }

    class CryptoPasswordResetTokenGenerator {
        +generate() GeneratedPasswordResetToken
        +hash(token: string) string
    }

    class ConsolePasswordResetNotifier {
        +send(message: PasswordResetMessage) void
    }

    class BrevoPasswordResetNotifier {
        +send(message: PasswordResetMessage) void
    }

    class QueuePasswordResetNotifier {
        +send(message: PasswordResetMessage) void
    }

    class PasswordResetMessage {
        <<type>>
        +name: string
        +to: string
        +token: string
        +expiresAt: Date
    }

    class buildPasswordResetMessage {
        <<function>>
        +buildPasswordResetMessage(input) Message
    }

    class Message {
        <<type>>
        +name: string
        +email: string
        +subject: string
        +content: string
    }

    class EmailQueuePublisher {
        <<abstract>>
        +publish(message: Message) void
        +close() void
    }

    class EmailQueueLifecycle {
        +onApplicationShutdown() void
    }

    class MailConfig {
        <<type>>
        +provider: console|brevo|queue
        +passwordResetUrl: string
        +brevoApiKey?: string
        +mailFromEmail?: string
        +mailFromName?: string
    }

    class AccountsExceptionFilter {
        +catch(exception, host) void
    }

    class AccountsJsonFile {
        seed.json
    }

    AccountController --> CreateAccountService
    AuthController --> LoginService
    PasswordResetController --> RequestPasswordResetService
    PasswordResetController --> ResetPasswordService

    CreateAccountService --> AccountRepository
    CreateAccountService --> PasswordHasher
    CreateAccountService ..> AccountTypeDefinition : valida atributos
    LoginService --> AccountRepository
    LoginService --> PasswordHasher
    LoginService --> TokenGenerator
    RequestPasswordResetService --> AccountRepository
    RequestPasswordResetService --> PasswordResetTokenRepository
    RequestPasswordResetService --> PasswordResetTokenGenerator
    RequestPasswordResetService --> PasswordResetNotifier
    ResetPasswordService --> AccountRepository
    ResetPasswordService --> PasswordResetTokenRepository
    ResetPasswordService --> PasswordResetTokenGenerator
    ResetPasswordService --> PasswordHasher

    JsonAccountRepository ..|> AccountRepository
    BcryptPasswordHasher ..|> PasswordHasher
    JwtTokenGeneratorService ..|> TokenGenerator
    InMemoryPasswordResetTokenRepository ..|> PasswordResetTokenRepository
    CryptoPasswordResetTokenGenerator ..|> PasswordResetTokenGenerator
    ConsolePasswordResetNotifier ..|> PasswordResetNotifier
    BrevoPasswordResetNotifier ..|> PasswordResetNotifier
    QueuePasswordResetNotifier ..|> PasswordResetNotifier

    ConsolePasswordResetNotifier --> MailConfig
    BrevoPasswordResetNotifier --> MailConfig
    QueuePasswordResetNotifier --> MailConfig
    QueuePasswordResetNotifier --> EmailQueuePublisher : publica
    QueuePasswordResetNotifier ..> buildPasswordResetMessage : monta mensagem
    buildPasswordResetMessage ..> Message : devolve
    EmailQueuePublisher ..> Message : publica
    EmailQueueLifecycle --> EmailQueuePublisher : fecha no shutdown

    JsonAccountRepository --> AccountsJsonFile

    PasswordResetNotifier ..> PasswordResetMessage : recebe
    RequestPasswordResetService ..> PasswordResetMessage : envia name/to/token/expiresAt

    Account --> UserType
    Account --> AccountTypeDefinition : usa registro
    Account --> AccountAttributes
    CreateAccountDto --> UserType
    AccountResponseDto --> UserType
```

## Observações

1. `AccountRepository`, `PasswordHasher` e `TokenGenerator` são portas de domínio declaradas como classes abstratas e injetadas pelo próprio tipo, sem `@Inject(Symbol)`.
2. O Serviço de Contas é apenas emissor de JWT. Validação do token, logout e revogação do `jti` ficam no API Gateway (ADR-0007).
3. A senha original não deve ser armazenada. A entidade `Account` mantém somente `passwordHash`.
4. Tipos de conta são dados de configuração em `domain/account-type.ts`: cada tipo declara seus `acceptedAttributes` e uma validação opcional (que cobre campos obrigatórios e regras específicas). A entidade `Account` guarda esses campos em `attributes`, de forma genérica, e expõe `oab` apenas como atalho de compatibilidade com o contrato atual.
5. Para adicionar um novo tipo de conta, basta incluir o membro em `UserType`, a definição em `ACCOUNT_TYPE_DEFINITIONS` (o `Record` obriga o compilador a cobrar isso) e os campos específicos no `CreateAccountDto`/`AccountController`. Entidade, repositório e serviços de aplicação permanecem inalterados.
6. `BcryptPasswordHasher` armazena as senhas com bcrypt (salt de 10 rounds); o seed usa hashes bcrypt e mantém `000000` como fixture de demonstração.
7. A recuperação de senha (REQ-02) é implementada no próprio Serviço de Contas: `RequestPasswordResetService` cria um token de uso único (hash SHA-256 em repouso, TTL de 1 hora) e `ResetPasswordService` valida o token, aplica a política forte e troca a senha. As páginas do web existem; o gateway ainda não faz proxy dessas rotas.
8. A persistência em arquivos JSON é provisória e pressupõe, nesta etapa, uma execução controlada com uma única instância da aplicação.
9. Os DTOs de saída (`AccountResponseDto` e `AuthResponseDto`) são classes puras, apenas com dados, seguindo o padrão dos demais serviços.
10. `POST /auth/login` responde `200` (`@HttpCode(200)`).
11. A política de senha (`domain/password-policy.ts`) é aplicada no `CreateAccountService` e no `ResetPasswordService`; senhas fracas respondem HTTP 422 com todos os motivos.
12. `MailConfig` seleciona o notificador: `MAIL_PROVIDER=console` apenas fora de produção, `MAIL_PROVIDER=brevo` com credenciais e `MAIL_PROVIDER=queue` para publicar na fila (ADR-0012). O `ConsolePasswordResetNotifier` registra o link no log; o `BrevoPasswordResetNotifier` envia por HTTP usando `fetch` nativo; o `QueuePasswordResetNotifier` monta a `Message` com `buildPasswordResetMessage` (`@veridit/contracts`) e publica via `EmailQueuePublisher` (`@veridit/messaging`). A configuração da fila (`loadEmailQueueConfig`) só é lida quando o provedor é `queue`, e um `EmailQueueLifecycle` fecha a conexão no shutdown.
13. Os tokens de reset ficam em memória (`InMemoryPasswordResetTokenRepository`): são perdidos no restart e não são compartilhados entre instâncias. JWTs emitidos antes da troca de senha continuam válidos até expirarem.
14. `POST /auth/forgot-password` responde `202` com mensagem genérica mesmo para e-mail inexistente ou falha do notificador; `POST /auth/reset-password` responde `200`, `400` para token inválido/expirado e `422` para senha fraca.
15. Com `MAIL_PROVIDER=queue`, a falha de publicação é capturada pelo `RequestPasswordResetService` e registrada como `warn`; a resposta continua `202` e nenhum dado do e-mail/token vaza no log. `MAIL_PROVIDER=queue` + `QUEUE_PROVIDER=memory` em produção falha no boot da fila.
16. O `EmailQueuePublisher` vem de `@veridit/messaging` e é escolhido por `QUEUE_PROVIDER` (`memory` ou `rabbitmq`); a `Message` e o `buildPasswordResetMessage` vêm de `@veridit/contracts`.
