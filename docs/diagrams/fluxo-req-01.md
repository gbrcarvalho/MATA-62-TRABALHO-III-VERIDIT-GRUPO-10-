# Fluxo — REQ 01: Cadastro de usuário

```mermaid
flowchart TD
    A([Início]) --> B[Cliente envia POST /accounts]
    B --> C[ValidationPipe valida CreateAccountDto]
    C --> D{Dados válidos?}
    D -- Não --> E[Retorna HTTP 400]
    E --> Z([Fim])
    D -- Sim --> F[CreateAccountService busca conta por e-mail]
    F --> G{E-mail já cadastrado?}
    G -- Sim --> H[Retorna HTTP 409]
    H --> Z
    G -- Não --> I[CreateAccountService busca conta por CPF]
    I --> J{CPF já cadastrado?}
    J -- Sim --> H
    J -- Não --> K{Atributos do tipo são válidos?}
    K -- Não --> E
    K -- Sim --> L[PasswordHasher gera o hash da senha]
    L --> M[AccountRepository adiciona a conta em memória]
    M --> N{Persistência concluída?}
    N -- Não --> O[Retorna HTTP 500]
    O --> Z
    N -- Sim --> P[Retorna HTTP 201 Created]
    P --> Z
```

> A política de senha (`domain/password-policy.ts`) é aplicada no cadastro: senhas com menos de 8 ou mais de 72 caracteres, ou sem maiúscula, minúscula, número ou símbolo, respondem HTTP 422 com todos os motivos.
