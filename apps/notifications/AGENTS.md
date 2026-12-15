# AGENTS.md — Serviço de Notificações

Guia para agentes que alteram `apps/notifications`. Leia também o `AGENTS.md` da raiz. Este arquivo complementa o raiz e não o substitui. Não repete o conteúdo de `README.md`, `PENDING.md` nem das ADRs: consulte-os.

## 1. Escopo

- Consome a fila de e-mail (`email.requested`), renderiza o layout do Veridit e envia por SMTP.
- Não conhece regras de contas, créditos ou captura. Tudo o que o e-mail precisa vem na mensagem.
- Não expõe rotas de envio. Só `GET /health`.

## 2. Documentação que manda

- `README.md`: arquitetura, contrato da mensagem, variáveis, guardas de boot e testes.
- `PENDING.md`: pendências. Atualize-o ao concluir ou mudar uma pendência.
- ADR-0012 (fila de tarefas) e ADR-0005/0006 em `docs/adrs/`.
- `docs/desvios/`: desvios ativos que afetam os produtores (ADR-003 e ADR-011 na Captura).

## 3. Regras

- **Assíncrono e isolado**: nada aqui pode bloquear captura ou pagamento. Falha de envio não deve propagar para os produtores.
- **Entrega**: sucesso faz `ack`; erro faz `nack(msg, false, false)` e cai na DLQ. Não adicione retry, idempotência ou reprocessamento da DLQ sem decisão registrada em `PENDING.md`.
- **HTML**: `content` é HTML confiável e não é escapado pelo renderer. Não insira dados de usuário sem escape. Nome, e-mail e assunto são escapados no layout.
- **Contrato**: `Message` e `parseMessage` vêm de `@veridit/contracts`; topologia e publishers vêm de `@veridit/messaging`. Mudança de contrato exige atualizar os produtores e o pacote compartilhado.
- **Produção**: `QUEUE_PROVIDER=memory` e `filesystem` são proibidos com `NODE_ENV=production`. Não contorne essas guardas.
- **Configuração**: variáveis compartilhadas (fila, RabbitMQ, porta e remetente) ficam em `.env.global.dev`; `RABBITMQ_PREFETCH` e `SMTP_*` ficam em `apps/notifications/.env.local.dev`, com modelo em `.env.local.dev.example`.
- **Filesystem**: um único consumer por `QUEUE_DIRECTORY`.
- **Schema**: não acesse dados de outros domínios.

## 4. Convenções

- ESM: imports relativos terminam em `.js`. Use `import.meta.dirname`, nunca `__dirname`.
- Testes com Vitest (`vi.fn()`). Unitários em `src/**/*.spec.ts`; e2e em `test/*.e2e-spec.ts`; integração em `test/*.integration-spec.ts`.
- Dependências só com `pnpm --filter notifications add <pacote>`.
- Commits em Conventional Commits, inglês, escopo `notifications`.

## 5. Fluxo de trabalho

1. Localize o comportamento em `README.md` e na ADR-0012.
2. Escreva ou atualize testes unitários junto da mudança.
3. Rode `pnpm --filter notifications test`, `test:e2e`, `test:integration` (quando tocar em consumers ou spool) e `build`. Lint: `pnpm lint` na raiz.
4. Atualize `README.md` e `PENDING.md` se comportamento, rotas, variáveis ou pendências mudarem.
5. Faça commits pequenos, um por mudança lógica.
