# Frontend — Veridit

Interface do Veridit em Next.js 16 (App Router) e React 19. Consome apenas o API Gateway: o navegador nunca fala com os serviços internos diretamente.

Regras de trabalho e a versão específica do Next estão em [`AGENTS.md`](AGENTS.md). Leia-o antes de escrever código, porque esta versão do Next tem diferenças em relação ao que é comum.

## Rotas

| Rota                        | Função                                                                                                                                         |
| --------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------- |
| `/`                         | Página inicial.                                                                                                                                |
| `/login`                    | Login (REQ-03). Guarda o token no `localStorage` (chave `token`).                                                                              |
| `/register`                 | Cadastro de usuário (REQ-01).                                                                                                                  |
| `/forgot-password`          | Solicita o link de recuperação de senha (REQ-02).                                                                                              |
| `/reset-password`           | Define nova senha a partir do token recebido por e-mail (REQ-02).                                                                              |
| `/dashboard`                | Painel do usuário autenticado.                                                                                                                 |
| `/profile`, `/profile/edit` | Dados da conta.                                                                                                                                |
| `/credits`                  | Pacotes e saldo (REQ-05).                                                                                                                      |
| `/credits/checkout`         | Compra de créditos e cobrança (REQ-05 e REQ-06). Consulta o status da compra a cada 3 s.                                                       |
| `/credits/history`          | Histórico de compras.                                                                                                                          |
| `/records`                  | Lista de registros, criação de novo registro e detalhe com os artefatos (REQ-12 e REQ-13).                                                     |
| `/records/[id]/gravacao`    | Sessão interativa do navegador remoto: quadros via WebSocket, entradas, gravação, prints, conclusão e cancelamento (REQ-08, REQ-09 e REQ-11a). |

## Estrutura

```text
src/
├── app/            # rotas (App Router)
├── lib/
│   └── api.ts      # cliente HTTP: adiciona Authorization: Bearer a partir do localStorage
└── services/       # chamadas por domínio: auth, capture, credits, records
```

Chamadas HTTP passam por `src/lib/api.ts`. O WebSocket da captura é aberto em `src/services/capture.ts` (`captureStreamUrl`), que converte `NEXT_PUBLIC_API_URL` para `ws:`/`wss:`. A autenticação do WebSocket é feita pela primeira mensagem `{ token }`, enviada depois da conexão.

## Configuração

| Variável              | Padrão                  | Uso                                                                                    |
| --------------------- | ----------------------- | -------------------------------------------------------------------------------------- |
| `NEXT_PUBLIC_API_URL` | `http://localhost:3009` | Origem do API Gateway. Lida pelo cliente HTTP e pelo WebSocket de captura.             |
| `VERIDIT_ENV`         | —                       | `test` faz o `next.config.ts` carregar `.env.global.test` em vez de `.env.global.dev`. |

O `next.config.ts` carrega `.env.global.dev` (ou `.env.global.test`, com `VERIDIT_ENV=test`) da raiz e depois o `loadEnvConfig` padrão. Não há `.env.local` no web.

No modo de teste, `NEXT_PUBLIC_API_URL` aponta para o simulador de pagamento (`http://localhost:3010`), que encaminha HTTP e o upgrade WebSocket ao gateway. Por isso o web funciona igual nos dois modos.

## Como rodar

Na raiz do monorepo:

```bash
pnpm install
node ./scripts/create-env.cjs
pnpm dev                 # sobe backend e web (o web roda start:dev, ou seja next dev)
```

Só o web:

```bash
pnpm --filter web dev
```

Modo de teste (MailDev, captura com Playwright e fila em disco):

```bash
pnpm start:test          # o web roda start:test (cross-env VERIDIT_ENV=test next dev)
```

Acesse `http://localhost:3000`.

## Scripts

| Script                         | O que faz                                 |
| ------------------------------ | ----------------------------------------- |
| `pnpm --filter web dev`        | `next dev` (ambiente de desenvolvimento). |
| `pnpm --filter web start:test` | `next dev` com `VERIDIT_ENV=test`.        |
| `pnpm --filter web build`      | Build de produção.                        |
| `pnpm --filter web start`      | Servidor de produção (após `build`).      |
| `pnpm --filter web lint`       | `next lint`.                              |

## Limitações conhecidas

- A lista de registros carrega até 1000 itens para filtrar e paginar no navegador (ver `apps/records/PENDING.md`, seção 10).
- O vídeo do detalhe é carregado inteiro por blob; não há streaming com `Range`. WebM toca em Chrome e Edge; Safari pode não tocar.
- Não há tela para `creditState` pendente (`COMMIT_PENDING`, `RELEASE_PENDING`, `UNSETTLED`).
- O web depende do campo `createAt` (grafia com typo) do DTO de conta, por compatibilidade. A correção exige atualizar o web junto (ver `apps/accounts/PENDING.md`).

Pendências completas estão em [`PENDING.md` da raiz](../../PENDING.md).
