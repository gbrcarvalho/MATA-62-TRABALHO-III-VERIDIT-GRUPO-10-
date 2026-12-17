# Serviço de Contas (accounts)

Serviço NestJS responsável pelo cadastro de usuários (REQ-01), login com emissão de JWT (REQ-03) e API de recuperação de senha (REQ-02). A validação do token, o logout e a revogação do `jti` ficam no API Gateway (ADR-0007). As rotas de recuperação de senha já têm proxy público no gateway e as páginas `/forgot-password` e `/reset-password` existem no web.

## Stack e organização

- NestJS 12, TypeScript 6, Vitest 4, ESM.
- `src/domain/`: entidades, tipos, erros e portas abstratas.
- `src/application/`: casos de uso (`CreateAccountService`, `LoginService`, `RequestPasswordResetService`, `ResetPasswordService`).
- `src/infra/`: controllers, DTOs, repositório JSON, hasher, gerador de JWT, repositório/gerador/notificadores do reset, filtro e módulo.

## Endpoints

| Método | Rota                    | Acesso  | Resposta                       |
| ------ | ----------------------- | ------- | ------------------------------ |
| `POST` | `/accounts`             | Público | `201` com `AccountResponseDto` |
| `POST` | `/auth/login`           | Público | `200` com `AuthResponseDto`    |
| `POST` | `/auth/forgot-password` | Público | `202` com mensagem genérica    |
| `POST` | `/auth/reset-password`  | Público | `200` com mensagem de sucesso  |

### Cadastro

```http
POST /accounts
Content-Type: application/json

{
  "name": "Ana Silva",
  "email": "ana@example.com",
  "password": "Senha@123",
  "cpf": "123.456.789-09",
  "type": "COMMON"
}
```

O seed já contém `joao@example.com` e `maria@example.com`; use outro e-mail no cadastro para não receber `409`. Para `LAWYER`, envie também `oab`. A resposta não expõe `password` nem `passwordHash`.

A senha precisa ter entre 8 e 72 caracteres, com maiúscula, minúscula, número e símbolo. Senhas fracas respondem `422` com a lista de motivos. A senha é armazenada com bcrypt; a senha de demonstração `000000` do seed continua válida apenas como fixture.

### Login

```http
POST /auth/login
Content-Type: application/json

{
  "email": "joao@example.com",
  "password": "000000"
}
```

A resposta contém `accessToken`, `tokenType`, `expiresIn` e os dados da conta em `accountResponseDto`. O JWT inclui o claim `name`, que o gateway repassa à Captura como `X-User-Name`; tokens emitidos antes dessa mudança não têm o claim até o próximo login.

### Recuperação de senha

Solicitar o link:

```http
POST /auth/forgot-password
Content-Type: application/json

{
  "email": "joao@example.com"
}
```

A resposta é sempre `202` com `{ "message": "If the email exists, a reset link has been sent." }`, exista ou não a conta — isso evita enumeração de e-mails. E-mail inválido responde `400`.

Trocar a senha:

```http
POST /auth/reset-password
Content-Type: application/json

{
  "token": "<token recebido por e-mail>",
  "password": "NovaSenha@456"
}
```

A resposta é `200` com `{ "message": "Password updated successfully." }`. Token inválido/expirado responde `400` e senha fraca responde `422` com os motivos, sem consumir o token. O token é de uso único, guardado apenas como hash SHA-256 e expira em 1 hora; uma nova solicitação invalida o token anterior.

A recuperação de senha não envia e-mail diretamente. O notificador é escolhido pelo `QUEUE_PROVIDER` (`@veridit/messaging`):

| `QUEUE_PROVIDER`          | Quando usar                                         | O que faz                                                                                                   |
| ------------------------- | --------------------------------------------------- | ----------------------------------------------------------------------------------------------------------- |
| `memory` (padrão)         | Desenvolvimento local e testes, sem broker          | `ConsolePasswordResetNotifier` escreve no log a `Message` que seria publicada; não entrega.                 |
| `rabbitmq` / `filesystem` | Integração com o Serviço de Notificações (ADR-0012) | `QueuePasswordResetNotifier` publica a `Message` via `EmailQueuePublisher`; o Notifications envia por SMTP. |

A `Message` é montada com `buildPasswordResetMessage` (`@veridit/contracts`) nos dois casos. Em produção `memory` é bloqueado pelo `loadEmailQueueConfig`, então o console não é usado fora de desenvolvimento. O envio é assíncrono: a falha de publicação não altera a resposta `202` genérica.

O link aponta para `PASSWORD_RESET_URL` (padrão `http://localhost:3000/reset-password`). A página existe no web e as rotas são acessadas pelo gateway.

## Tipos de conta

- `COMMON`: apenas os dados básicos.
- `LAWYER`: exige `oab`.

O registro declarativo fica em `src/domain/account-type.ts`. A entrada usa o nome do tipo e a resposta usa o código numérico.

## Configuração

Variáveis lidas pelo serviço:

- `ACCOUNTS_SERVICE_PORT` (padrão `3001`)
- `JWT_SECRET` (obrigatória, mínimo de 32 caracteres; vem do `.env.global.dev`)
- `JWT_EXPIRATION` (segundos; inteiro positivo, padrão `1200`)
- `FRONTEND_URL` (CORS; padrão `http://localhost:3000`)
- `PASSWORD_RESET_URL` (link do e-mail; padrão `http://localhost:3000/reset-password`; vem do `.env.local.dev` do app)
- `QUEUE_PROVIDER` (`memory`, `rabbitmq` ou `filesystem`; `memory` imprime a mensagem no console, `rabbitmq` e `filesystem` publicam; `memory` é proibido em produção)
- `QUEUE_DIRECTORY` (spool do provider `filesystem`; use um caminho absoluto e o mesmo nos três serviços)
- `QUEUE_POLL_INTERVAL_MS` (intervalo de polling do consumer `filesystem`, em ms; inteiro positivo, padrão `1000`)
- `RABBITMQ_URL`, `RABBITMQ_EMAIL_EXCHANGE`, `RABBITMQ_EMAIL_QUEUE`, `RABBITMQ_EMAIL_ROUTING_KEY`, `RABBITMQ_PREFETCH` (transporte da fila quando `QUEUE_PROVIDER=rabbitmq`)

Os scripts de execução carregam `../../.env.global.dev` (compartilhado) e `.env.local.dev` deste app (privado). As variáveis compartilhadas (`JWT_SECRET`, `JWT_EXPIRATION`, `ACCOUNTS_SERVICE_PORT`, `FRONTEND_URL`, `NODE_ENV` e as de fila `QUEUE_*` e `RABBITMQ_*`) ficam no global. O local guarda só `PASSWORD_RESET_URL`. Para criar o local, copie `.env.local.dev.example`. Não duplique `JWT_SECRET` no `.env.local.dev`.

## Como rodar

```bash
pnpm install
node ./scripts/create-env.cjs   # cria .env.global.dev na raiz e apps/accounts/.env.local.dev (não sobrescreve)
pnpm --filter accounts start:dev
```

## Testes

```bash
pnpm --filter accounts test
pnpm --filter accounts test:e2e
pnpm --filter accounts lint
pnpm --filter accounts build
```

Os testes unitários cobrem a configuração de e-mail, o `QueuePasswordResetNotifier` e o `ConsolePasswordResetNotifier`. Os e2e cobrem o fluxo de reset; `console-password-reset.e2e-spec.ts` verifica que, com `QUEUE_PROVIDER=memory`, o módulo usa o console e não registra publisher, e `queue-password-reset.e2e-spec.ts` verifica a publicação com publisher em memória e a falha de publicação neutra.

## Dívidas conhecidas

- Persistência mockada em `database/seed.json`, carregada em memória; contas criadas em runtime são perdidas ao reiniciar.
- Senhas usam bcrypt (`BcryptPasswordHasher`); o seed de demonstração usa `joao@example.com` / `000000` como fixture.
- A política de senha é aplicada no cadastro e no reset.
- O login responde `200`.
- Tokens de reset ficam em memória: são perdidos no restart e não são compartilhados entre instâncias.
- O Contas não envia e-mail diretamente: com `QUEUE_PROVIDER=memory` a mensagem é apenas escrita no log.
- JWTs emitidos antes da troca de senha continuam válidos até expirarem (20 min por padrão).
- Não há rate limiting próprio em `/auth/forgot-password` nem em `/auth/reset-password`; o gateway limita essas rotas a 10 requisições por minuto por IP, em memória.
- O link de reset aponta para `/reset-password`; a página existe no web e o gateway faz proxy público de `/auth/forgot-password` e `/auth/reset-password`.
- `AccountResponseDto` expõe `createAt` (grafia com typo) por compatibilidade com o frontend; a correção fica para a etapa de integração web.

O backlog completo de dívidas, prioridades e próximos passos está em [`PENDING.md`](./PENDING.md).
