# Diagrama de sequência — REQ 03: Login

```mermaid
sequenceDiagram
    autonumber
    actor Cliente
    participant Controller as AuthController
    participant Service as LoginService
    participant Accounts as AccountRepository
    participant JSON as database/seed.json
    participant Hasher as PasswordHasher
    participant JWT as JwtTokenGeneratorService

    Cliente->>Controller: POST /auth/login (e-mail, senha)
    Controller->>Controller: ValidationPipe valida LoginDto
    alt Dados inválidos
        Controller-->>Cliente: HTTP 400 Bad Request
    else Dados válidos
        Controller->>Service: execute(credentials)
        Service->>Accounts: findByEmail(email)
        Accounts->>JSON: Consultar conta pelo e-mail
        JSON-->>Accounts: Conta encontrada ou não
        Accounts-->>Service: Account ou undefined

        alt Conta não encontrada
            Service-->>Controller: InvalidCredentials
            Controller-->>Cliente: HTTP 401 Unauthorized
        else Conta encontrada
            Service->>Hasher: compare(password, passwordHash)
            Hasher-->>Service: Resultado da comparação
            alt Senha incorreta
                Service-->>Controller: InvalidCredentials
                Controller-->>Cliente: HTTP 401 Unauthorized
            else Senha correta
                Service->>JWT: generate(userId, email, type)
                JWT-->>Service: accessToken + expiresIn
                Service-->>Controller: LoginResult
                Controller-->>Cliente: HTTP 200 OK (AuthResponseDto)
            end
        end
    end
```

> O login responde `200` (`@HttpCode(200)`).
