# Fluxo — REQ 02: Recuperação de senha

## Solicitação do link

```mermaid
flowchart TD
    A([Início]) --> B[Cliente envia POST /auth/forgot-password]
    B --> C[ValidationPipe valida ForgotPasswordDto]
    C --> D{E-mail válido?}
    D -- Não --> E[Retorna HTTP 400]
    E --> Z([Fim])
    D -- Sim --> F[Normaliza o e-mail e busca a conta]
    F --> G{Conta encontrada?}
    G -- Não --> H[Retorna HTTP 202 com mensagem genérica]
    H --> Z
    G -- Sim --> I[Apaga tokens anteriores do usuário]
    I --> J[Gera token aleatório de 32 bytes]
    J --> K[Calcula o hash SHA-256 do token]
    K --> L[Salva userId, tokenHash e expiração de 1 hora]
    L --> M[Notifier envia o link por e-mail]
    M --> N{Envio falhou?}
    N -- Sim --> O[Registra aviso e não revela a falha]
    N -- Não --> P[Retorna HTTP 202 com a mesma mensagem genérica]
    O --> P
    P --> Z
```

## Confirmação da nova senha

```mermaid
flowchart TD
    A([Início]) --> B[Cliente envia POST /auth/reset-password]
    B --> C[ValidationPipe valida ResetPasswordDto]
    C --> D{Dados válidos?}
    D -- Não --> E[Retorna HTTP 400]
    E --> Z([Fim])
    D -- Sim --> F[Calcula o hash SHA-256 do token recebido]
    F --> G[Busca o token pelo hash]
    G --> H{Token existe e está no prazo?}
    H -- Não --> I[Retorna HTTP 400: token inválido ou expirado]
    I --> Z
    H -- Sim --> J[Busca a conta pelo userId]
    J --> K{Conta existe?}
    K -- Não --> I
    K -- Sim --> L[Valida a política forte de senha]
    L --> M{Senha forte?}
    M -- Não --> N[Retorna HTTP 422 com os motivos sem consumir o token]
    N --> Z
    M -- Sim --> O[Calcula o hash bcrypt da nova senha]
    O --> P[Atualiza a senha da conta]
    P --> Q[Apaga todos os tokens do usuário]
    Q --> R[Retorna HTTP 200: senha atualizada]
    R --> Z
```

> `POST /auth/forgot-password` responde `202` e `POST /auth/reset-password` responde `200` (`@HttpCode`). A resposta de solicitação é idêntica para e-mails existentes e inexistentes, e falhas do notifier não alteram a resposta.
