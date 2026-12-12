# `@veridit/contracts`

Contrato compartilhado das mensagens de e-mail trocadas pela fila de notificações (ADR-0012), além dos builders que montam o HTML e dos utilitários de escape.

O pacote não conhece fila, broker, SMTP nem regra de domínio: apenas define **o formato da mensagem** e como produzi-la com segurança. Quem publica é o Serviço de Contas/Créditos; quem renderiza e envia é o Serviço de Notificações.

## Conteúdo

```text
src/
├── message.ts               # tipo Message
├── message-validation.ts    # parseMessage + InvalidMessageError
├── email-builders.ts        # builders de compra e de reset de senha
├── html.ts                  # escapeHtml
└── index.ts                 # API pública do pacote
```

## API

| Export                                    | Descrição                                                                   |
| ----------------------------------------- | --------------------------------------------------------------------------- |
| `Message`                                 | Contrato da fila: `{ name, email, subject, content }`.                      |
| `parseMessage(raw)`                       | Valida `Buffer`, string JSON ou objeto e devolve uma `Message` normalizada. |
| `InvalidMessageError`                     | Erro lançado quando o payload é inválido.                                   |
| `buildPurchaseConfirmationMessage(input)` | Monta a mensagem de confirmação de compra de créditos.                      |
| `buildPasswordResetMessage(input)`        | Monta a mensagem de redefinição de senha, com link e expiração.             |
| `buildResetLink(resetUrl, token)`         | Monta o link preservando query string e codificando o token.                |
| `escapeHtml(value)`                       | Escapa `& < > " '` para inserção segura em HTML.                            |

### Formato da mensagem

```ts
type Message = {
  name: string; // nome do destinatário
  email: string; // e-mail do destinatário
  subject: string; // assunto em texto puro
  content: string; // corpo em HTML confiável
};
```

Regras de `parseMessage`:

- `name`, `email` e `subject` são aparados; `content` é preservado como está.
- `name`, `email`, `subject` e `content` precisam ser strings não vazias.
- `email` precisa casar com um formato básico de e-mail.
- Qualquer violação lança `InvalidMessageError` com a causa.

### Builders

Os builders escapam os dados de usuário que entram no HTML. O `content` resultante é **HTML confiável**: o Serviço de Notificações o insere no layout sem escapar novamente. Por isso, novos produtores devem usar `escapeHtml` (ou um builder) para qualquer texto vindo do usuário.

```ts
import { buildPasswordResetMessage } from '@veridit/contracts';

const message = buildPasswordResetMessage({
  name: account.name,
  email: account.email,
  resetUrl: 'http://localhost:3000/reset-password',
  token,
  expiresAt,
});
```

O builder de reset:

- preserva a query string da URL base;
- codifica o token com `encodeURIComponent`;
- escapa o link no HTML;
- formata a expiração em pt-BR (horário de Brasília).

## Uso no monorepo

O pacote é privado e consumido via workspace:

```json
"@veridit/contracts": "workspace:*"
```

Os imports resolvem para `dist`, então o pacote precisa ser compilado antes dos apps:

```bash
pnpm build:packages
```

`pnpm dev` e `pnpm test` na raiz já executam `build:packages` antes de subir os workspaces. O projeto é ESM: imports relativos internos terminam em `.js`.

## Testes

```bash
pnpm --filter @veridit/contracts test
```

Os testes cobrem validação do payload, builders, escape de HTML e formatação da expiração.

## Limitações

- `content` é tratado como HTML confiável; não há sanitização de HTML arbitrário.
- `EmailMessage` (saída do renderer, com `html`) continua local em `apps/notifications`.
- Não há templates, internacionalização nem versionamento de contrato.
- Não há integração com nenhum broker: o pacote só define e valida dados.
