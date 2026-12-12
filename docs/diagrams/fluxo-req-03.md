# Fluxo — REQ 03: Login

```mermaid
flowchart TD
    A([Início]) --> B[Cliente envia POST /auth/login]
    B --> C[ValidationPipe valida LoginDto]
    C --> D{Dados válidos?}
    D -- Não --> E[Retorna HTTP 400]
    E --> Z([Fim])
    D -- Sim --> F[LoginService busca conta pelo e-mail]
    F --> G{Conta encontrada?}
    G -- Não --> H[Retorna HTTP 401]
    H --> Z
    G -- Sim --> I[PasswordHasher compara senha informada com o hash]
    I --> J{Senha confere?}
    J -- Não --> H
    J -- Sim --> K[JwtTokenGeneratorService gera o JWT]
    K --> L[Retorna HTTP 200 com token]
    L --> Z
```

> O login responde `200` (`@HttpCode(200)`).
