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

A recuperação de senha tem três caminhos, escolhidos por `MAIL_PROVIDER`:

| Provedor  | Quando usar                                         | O que faz                                                                  |
| --------- | --------------------------------------------------- | -------------------------------------------------------------------------- |
| `console` | Desenvolvimento local sem SMTP                      | Registra o link no log; proibido em produção.                              |
| `brevo`   | Envio direto pela API do Brevo                      | Envia o e-mail sem passar pela fila; exige credenciais do Brevo.           |
| `queue`   | Integração com o Serviço de Notificações (ADR-0012) | Publica uma `Message` na fila; o Notifications renderiza e envia por SMTP. |

Com `MAIL_PROVIDER=queue`, o `QueuePasswordResetNotifier` monta a mensagem com `buildPasswordResetMessage` (`@veridit/contracts`) e publica via `EmailQueuePublisher` (`@veridit/messaging`). O envio é assíncrono: o Contas não conhece SMTP nem o provedor de e-mail. Nos três casos a falha de envio não altera a resposta `202` genérica, e a fila não bloqueia o `202`.

O link aponta para `PASSWORD_RESET_URL` (padrão `http://localhost:3000/reset-password`). A página existe no web e as rotas são acessadas pelo gateway.

## Tipos de conta

- `COMMON`: apenas os dados básicos.
- `LAWYER`: exige `oab`.

O registro declarativo fica em `src/domain/account-type.ts`. A entrada usa o nome do tipo e a resposta usa o código numérico.

## Configuração

Variáveis lidas pelo serviço:

- `ACCOUNTS_SERVICE_PORT` (padrão `3001`)
- `JWT_SECRET` (obrigatória, mínimo de 32 caracteres; vem do `.env` da raiz)
- `JWT_EXPIRATION` (segundos; inteiro positivo, padrão `1200`)
- `FRONTEND_URL` (CORS; padrão `http://localhost:3000`)
- `NODE_ENV` (quando `production`, `MAIL_PROVIDER=console` falha no boot)
- `MAIL_PROVIDER` (`console` é o padrão fora de produção; use `brevo` ou `queue` em produção)
- `BREVO_API_KEY`, `MAIL_FROM_EMAIL`, `MAIL_FROM_NAME` (obrigatórias quando `MAIL_PROVIDER=brevo`)
- `PASSWORD_RESET_URL` (link do e-mail; padrão `http://localhost:3000/reset-password`)
- `QUEUE_PROVIDER` (`memory`, `rabbitmq` ou `filesystem`; lida apenas quando `MAIL_PROVIDER=queue`; `memory` e `filesystem` são proibidos em produção)
- `QUEUE_DIRECTORY` (spool do provider `filesystem`; use um caminho absoluto e o mesmo nos três serviços)
- `QUEUE_POLL_INTERVAL_MS` (intervalo de polling do consumer `filesystem`, em ms; inteiro positivo, padrão `1000`)
- `RABBITMQ_URL`, `RABBITMQ_EMAIL_EXCHANGE`, `RABBITMQ_EMAIL_QUEUE`, `RABBITMQ_EMAIL_ROUTING_KEY`, `RABBITMQ_PREFETCH` (transporte da fila quando `MAIL_PROVIDER=queue`)

Os scripts de execução (`start`, `start:dev`, `start:debug` e `start:prod`) carregam `../../.env` e, opcionalmente, `apps/accounts/.env` para sobrescritas locais. Não duplique `JWT_SECRET` no `.env` do app.

## Como rodar

```bash
pnpm install
node ./scripts/create-env.cjs   # na raiz do monorepo
pnpm --filter accounts start:dev
```

## Testes

```bash
pnpm --filter accounts test
pnpm --filter accounts test:e2e
pnpm --filter accounts lint
pnpm --filter accounts build
```

Os testes unitários cobrem a configuração de e-mail e o `QueuePasswordResetNotifier`; o e2e cobre o fluxo de reset, incluindo `MAIL_PROVIDER=queue` com publisher em memória e falha de publicação neutra.

## Dívidas conhecidas

- Persistência mockada em `database/seed.json`, carregada em memória; contas criadas em runtime são perdidas ao reiniciar.
- Senhas usam bcrypt (`BcryptPasswordHasher`); o seed de demonstração usa `joao@example.com` / `000000` como fixture.
- A política de senha é aplicada no cadastro e no reset.
- O login responde `200`.
- Tokens de reset ficam em memória: são perdidos no restart e não são compartilhados entre instâncias.
- JWTs emitidos antes da troca de senha continuam válidos até expirarem (20 min por padrão).
- Não há rate limiting em `/auth/forgot-password` nem em `/auth/reset-password`.
- O link de reset aponta para `/reset-password`; a página existe no web e o gateway faz proxy público de `/auth/forgot-password` e `/auth/reset-password`.
- `AccountResponseDto` expõe `createAt` (grafia com typo) por compatibilidade com o frontend; a correção fica para a etapa de integração web.

O backlog completo de dívidas, prioridades e próximos passos está em [`PENDING.md`](./PENDING.md).
