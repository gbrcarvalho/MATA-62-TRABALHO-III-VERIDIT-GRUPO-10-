# UML — API Gateway

```mermaid
classDiagram
    direction TB

    class GatewayModule {
        <<module>>
        +imports: HttpModule, JwtModule
        +controllers: GatewayController, AuthController, RecordsController
        +providers: GatewayExceptionFilter, TokenVerificator, RevokedTokenRepository, AuthGuard, LogoutService
    }

    class GatewayController {
        +checkHealth() object
    }

    class AuthController {
        +login(body: email, password) object
        +createAccount(body: email, password) object
        +logout(request: AuthenticatedRequest) void
    }

    class RecordsController {
        +list(request, query) object
        +getById(request, recordId) object
    }

    class AuthGuard {
        +canActivate(context) boolean
    }

    class LogoutService {
        +execute(jti: string, exp: number) void
    }

    class TokenVerificator {
        <<abstract>>
        +verify(token: string) TokenPayload
    }

    class TokenVerificatorService {
        +verify(token: string) TokenPayload
    }

    class RevokedTokenRepository {
        <<abstract>>
        +revoke(jti: string, exp: number) void
        +isRevoked(jti: string) boolean
    }

    class InMemoryTokenRepository {
        -revokedTokensMap: Map~string, boolean~
        +revoke(jti: string, exp: number) void
        +isRevoked(jti: string) boolean
    }

    class TokenPayload {
        <<type>>
        +sub: string
        +email: string
        +type: number
        +jti: string
        +exp: number
        +iat?: number
    }

    class GatewayExceptionFilter {
        +catch(exception, host) void
    }

    class HttpService {
        <<@nestjs/axios>>
        +post(url, body)
        +get(url, config)
    }

    class JwtService {
        <<@nestjs/jwt>>
        +verify(token, options)
    }

    class routes {
        <<config>>
        +accounts.destiny: string
        +auth.login.destiny: string
        +records.destiny: string
    }

    class AccountsService {
        <<external>>
        Serviço de Contas — porta 3001
    }

    class RecordsService {
        <<external>>
        Serviço de Registros — porta 3002
    }

    GatewayModule --> GatewayController
    GatewayModule --> AuthController
    GatewayModule --> RecordsController
    GatewayModule --> GatewayExceptionFilter : APP_FILTER
    GatewayModule --> AuthGuard
    GatewayModule --> LogoutService

    AuthController --> HttpService : proxy login/cadastro
    AuthController --> LogoutService
    AuthController ..> AuthGuard : @UseGuards
    RecordsController --> HttpService : proxy records
    RecordsController ..> AuthGuard : @UseGuards (classe)

    AuthGuard --> TokenVerificator
    AuthGuard --> RevokedTokenRepository
    AuthGuard ..> TokenPayload : anexa em request.user

    TokenVerificatorService ..|> TokenVerificator
    TokenVerificatorService --> JwtService : HS256
    InMemoryTokenRepository ..|> RevokedTokenRepository
    LogoutService --> RevokedTokenRepository : revoke(jti, exp)

    HttpService --> routes : destino
    HttpService --> AccountsService : POST /auth/login, POST /accounts
    HttpService --> RecordsService : GET /records, GET /records/:id
```

## Rotas implementadas

| Método | Rota                     | Acesso                    | Destino / comportamento                                      |
| ------ | ------------------------ | ------------------------- | ------------------------------------------------------------ |
| `GET`  | `/health`                | Público                   | Resposta local (`{ health: 'ok' }`)                          |
| `POST` | `/auth/login`            | Público                   | Proxy para Serviço de Contas (`POST /auth/login`), `200`     |
| `POST` | `/accounts`              | Público                   | Proxy para Serviço de Contas (`POST /accounts`), `201`       |
| `POST` | `/auth/logout`           | `AuthGuard`               | Revoga o `jti` localmente (`LogoutService`), `200`           |
| `GET`  | `/records`               | `AuthGuard`               | Proxy para Serviço de Registros, injeta `X-User-Id` do token |
| `GET`  | `/records/:recordId`     | `AuthGuard`               | Proxy para Serviço de Registros, injeta `X-User-Id` do token |

## Observações

1. `AuthGuard` valida o `Authorization: Bearer` com `TokenVerificator` (HS256), exige `sub`, `jti`, `exp` e `type` no payload e rejeita `jti` revogado com `401`.
2. Nas rotas de `records`, o `X-User-Id` vem sempre do `sub` do token. Qualquer `X-User-Id` enviado pelo cliente é ignorado, pois o controller não repassa o header de entrada.
3. `LogoutService` grava o `jti` em `RevokedTokenRepository` (`InMemoryTokenRepository`). A revogação some no restart e não é compartilhada entre instâncias; a entrada é removida automaticamente ao expirar o `exp` do token.
4. O gateway não emite tokens: quem assina é o Serviço de Contas (ADR-0007). O `JwtModule` do gateway só é usado para verificação.
5. Rotas de recuperação de senha (`/auth/forgot-password` e `/auth/reset-password`) são públicas e fazem proxy para o Serviço de Contas (porta `3001`). Rotas de créditos, webhook de pagamento e captura também têm proxy, com identidade injetada a partir do token.
6. Falhas de upstream são mapeadas pelo `GatewayExceptionFilter`: erro com resposta preserva o status; timeout responde `504`; conexão recusada ou DNS responde `503`; demais erros sem resposta, `502`. O gateway não faz retry.
7. `main.ts` aplica `express-rate-limit` global (`max: 3` por minuto por IP). O texto da mensagem e o comentário citam 10 requisições, o que está inconsistente com o valor configurado.
8. `configureApp` habilita CORS para `FRONTEND_URL` com os headers `Content-Type` e `Authorization`.
9. `MockRevokedTokenRepository` em `src/mocks` é usado apenas pelos testes unitários do guard e do logout.
