# Diagrama de sequência — REQ 01: Cadastro de usuário

```mermaid
sequenceDiagram
    autonumber
    actor Cliente
    participant Controller as AccountController
    participant Service as CreateAccountService
    participant Hasher as PasswordHasher
    participant Repository as AccountRepository
    participant JSON as database/seed.json

    Cliente->>Controller: POST /accounts (dados da conta)
    Controller->>Controller: ValidationPipe valida CreateAccountDto
    alt Dados inválidos
        Controller-->>Cliente: HTTP 400 Bad Request
    else Dados válidos
        Controller->>Service: execute(input)
        Service->>Repository: findByEmail(email)
        Repository->>JSON: Consultar contas
        JSON-->>Repository: Contas cadastradas
        Repository-->>Service: Conta encontrada ou não

        alt E-mail já cadastrado
            Service-->>Controller: EmailAlreadyInUse
            Controller-->>Cliente: HTTP 409 Conflict
        else E-mail disponível
            Service->>Repository: findByCpf(cpf)
            Repository->>JSON: Consultar contas
            JSON-->>Repository: Contas cadastradas
            Repository-->>Service: Conta encontrada ou não

            alt CPF já cadastrado
                Service-->>Controller: CpfAlreadyInUse
                Controller-->>Cliente: HTTP 409 Conflict
            else CPF disponível
                Service->>Service: validateAccountAttributes(type, attributes)
                alt Atributos inválidos (ex.: LAWYER sem OAB)
                    Service-->>Controller: InvalidLawyerOab
                    Controller-->>Cliente: HTTP 400 Bad Request
                else Atributos válidos
                    Service->>Hasher: hash(password)
                    Hasher-->>Service: passwordHash
                    Service->>Repository: create(account)
                    Repository->>JSON: Adicionar em memória (sem escrever no arquivo)
                    JSON-->>Repository: Conta criada
                    Repository-->>Service: Account
                    Service-->>Controller: Account
                    Controller-->>Cliente: HTTP 201 Created (AccountResponseDto)
                end
            end
        end
    end
```

> A política de senha (`domain/password-policy.ts`) é verificada no início do `execute`; senha fraca responde HTTP 422 com todos os motivos. O `PasswordHasher` concreto é o `BcryptPasswordHasher`.
