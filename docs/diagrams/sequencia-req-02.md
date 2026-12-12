# Diagrama de sequência — REQ 02: Recuperação de senha

## Solicitação do link

```mermaid
sequenceDiagram
    autonumber
    actor Cliente
    participant Controller as PasswordResetController
    participant Service as RequestPasswordResetService
    participant Accounts as AccountRepository
    participant Tokens as PasswordResetTokenRepository
    participant Generator as PasswordResetTokenGenerator
    participant Notifier as PasswordResetNotifier

    Cliente->>Controller: POST /auth/forgot-password (e-mail)
    Controller->>Controller: ValidationPipe valida ForgotPasswordDto
    alt E-mail inválido
        Controller-->>Cliente: HTTP 400 Bad Request
    else E-mail válido
        Controller->>Service: execute({ email })
        Service->>Service: Normaliza o e-mail
        Service->>Accounts: findByEmail(email)
        Accounts-->>Service: Account ou undefined
        alt Conta não encontrada
            Service-->>Controller: retorna sem erro
            Controller-->>Cliente: HTTP 202 (mensagem genérica)
        else Conta encontrada
            Service->>Tokens: deleteByUserId(account.id)
            Service->>Generator: generate()
            Generator-->>Service: token + tokenHash
            Service->>Tokens: save({ userId, tokenHash, expiresAt })
            Service->>Notifier: send({ to, token, expiresAt })
            alt Notifier falha
                Notifier--xService: erro
                Service->>Service: registra aviso e continua
            end
            Service-->>Controller: concluído
            Controller-->>Cliente: HTTP 202 (mensagem genérica)
        end
    end
```

## Confirmação da nova senha

```mermaid
sequenceDiagram
    autonumber
    actor Cliente
    participant Controller as PasswordResetController
    participant Service as ResetPasswordService
    participant Tokens as PasswordResetTokenRepository
    participant Accounts as AccountRepository
    participant Generator as PasswordResetTokenGenerator
    participant Hasher as PasswordHasher

    Cliente->>Controller: POST /auth/reset-password (token, senha)
    Controller->>Controller: ValidationPipe valida ResetPasswordDto
    alt Dados inválidos
        Controller-->>Cliente: HTTP 400 Bad Request
    else Dados válidos
        Controller->>Service: execute({ token, password })
        Service->>Generator: hash(token)
        Generator-->>Service: tokenHash
        Service->>Tokens: findByTokenHash(tokenHash)
        Tokens-->>Service: PasswordResetToken ou undefined

        alt Token inexistente ou expirado
            Service-->>Controller: InvalidPasswordResetToken
            Controller-->>Cliente: HTTP 400 Bad Request
        else Token válido
            Service->>Accounts: findById(userId)
            Accounts-->>Service: Account ou undefined
            alt Conta inexistente
                Service-->>Controller: InvalidPasswordResetToken
                Controller-->>Cliente: HTTP 400 Bad Request
            else Conta encontrada
                Service->>Service: passwordStrengthErrors(password)
                alt Senha fraca
                    Service-->>Controller: WeakPassword(reasons)
                    Controller-->>Cliente: HTTP 422 (motivos, token preservado)
                else Senha forte
                    Service->>Hasher: hash(password)
                    Hasher-->>Service: passwordHash
                    Service->>Accounts: updatePassword(account.id, passwordHash)
                    Service->>Tokens: deleteByUserId(account.id)
                    Service-->>Controller: concluído
                    Controller-->>Cliente: HTTP 200 (senha atualizada)
                end
            end
        end
    end
```

> O token de reset é de uso único, armazenado apenas como hash SHA-256 e expira em 1 hora. A troca de senha não invalida JWTs já emitidos; eles continuam válidos até expirarem.
