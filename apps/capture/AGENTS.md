# AGENTS.md — Serviço de Captura

Guia para agentes que alteram `apps/capture`. Leia também o `AGENTS.md` da raiz, que define o contexto do produto, as regras entre serviços e as convenções gerais. Este arquivo complementa o raiz e não o substitui.

## NestJS

A versão do NestJS deste app pode ser mais nova do que o seu conhecimento. https://docs.nestjs.com/llms.txt indexa a documentação, com uma página em markdown por capítulo. Antes de adicionar uma biblioteca, verifique se há um pacote first-party do Nest.

Os pacotes do Nest são só ESM, e o projeto também: imports relativos terminam em `.js`, não use `__dirname` (use `import.meta.dirname`) e os testes usam Vitest (`vi.fn()`, não `jest.fn()`).

## 1. Escopo

Dono da captura de tela e da gravação executadas no servidor:

- início de registro com reserva síncrona de crédito (REQ-08 e REQ-11a);
- conclusão de gravação e de captura de tela, com selagem e gravação write-once (REQ-09 e REQ-11a);
- interrupção com liberação de reserva (ADR-002 e ADR-011);
- publicação do e-mail de conclusão (REQ-10 e REQ-11b), best-effort;
- gravação do registro compartilhado com o Serviço de Registros (desvio da ADR-006);
- reconciliação de créditos e de registros pendentes.

Não implemente aqui regras de créditos (saldo, compra, pagamento), listagem de registros, contas ou envio de e-mail (SMTP). Quem envia e-mail é o Serviço de Notificações.

## 2. Documentação que manda

- `README.md` deste serviço: como rodar, variáveis, endpoints, estados e dívidas.
- `PENDING.md`: pendências, desvios e itens fora do escopo. Atualize-o ao concluir ou mudar uma pendência.
- ADR-002, ADR-003, ADR-004, ADR-005, ADR-006, ADR-009, ADR-010, ADR-011 e ADR-012 em `docs/adrs/`.
- `docs/desvios/`: desvios ativos (ADR-003, ADR-006 e ADR-011). Nenhuma ADR é alterada para acomodar um desvio.
- `docs/diagrams/uml-capture.md` e `fluxo-req-08/09/10/11a/11b` e `sequencia-req-*`.

## 3. Arquitetura

Ports & Adapters:

```
src/
├── domain/          # entidade Capture, enums, eventos, erros, capture-url e portas (ports/)
├── application/     # casos de uso (um service por caso de uso) e funções auxiliares
├── infra/           # controllers, dtos, filters, config, engine, storage, gateways, records, repositories, files, queue, schedulers, stream, ids
├── app.module.ts
├── capture.module.ts
└── main.ts
```

- Fluxo: `Controller` → service de aplicação → porta (`domain/ports`) → adaptador (`infra`).
- Regra de dependência: `infra` → `application` → `domain`. `domain` não importa NestJS, HTTP, fila ou sistema de arquivos.
- Portas são classes abstratas injetadas pelo próprio tipo, sem `@Inject(Symbol)`.
- Adaptadores são escolhidos por configuração no `capture.module.ts` (`CAPTURE_ENGINE`, `QUEUE_PROVIDER` e similares).
- Adaptadores em memória (`in-memory-*`) ficam em `infra/` e são usados nos testes via `overrideProvider`, sem lógica de negócio.
- Serviços de aplicação lançam erros de domínio (`domain/errors.ts`); o `CaptureExceptionFilter` mapeia para HTTP. Não lance `HttpException` na camada de aplicação.
- Não há `ConfigModule` nem `@nestjs/schedule`. As variáveis vêm do `--env-file`: `../../.env.global.dev` (compartilhadas, como porta, segredo de integridade, fila, Registros e `HTTP_TIMEOUT_MS`) e `.env.local.dev` (privadas do Captura, com modelo em `.env.local.dev.example`). Os schedulers usam `setInterval` com `unref` (`infra/schedulers/`).

## 4. Regras de domínio e segurança

- **Identidade**: `X-User-Id`, `X-User-Email` e `X-User-Name` vêm do API Gateway. Nunca aceite esses headers vindos diretamente do cliente. Ausência ou valor vazio responde `401`. O serviço não deve ser exposto fora do gateway.
- **Estado da captura**: transições só pela entidade `Capture`. `COMPLETED` e `INTERRUPTED` são terminais. Transição inválida lança `InvalidCaptureTransition` (`409`). `complete` e `interrupt` são idempotentes nos estados em que a operação já foi feita.
- **Estado do crédito (`creditState`)**: tem transições próprias, independentes do estado da captura. Falha de commit ou release não reverte a captura; vira `COMMIT_PENDING` ou `RELEASE_PENDING` e a reconciliação tenta de novo. `404` do Créditos vira `UNSETTLED` (revisão manual, sem retry automático).
- **Reserva**: o início reserva 1 crédito de forma síncrona antes de persistir. Sem saldo responde `422`; Créditos indisponível responde `502` e nada é persistido (desvio ADR-003).
- **Artefatos**: gravados uma única vez (`wx`), nunca sobrescritos, com hash SHA-256 e manifesto assinado por HMAC-SHA256 via `@veridit/integrity`. Nome de artefato sanitizado (sem `..` nem separadores).
- **Segredo de assinatura**: `INTEGRITY_SIGNING_SECRET` com pelo menos 32 caracteres; obrigatório em produção. Não commite segredos nem use o fallback de desenvolvimento em produção.
- **Registro compartilhado**: só a Captura escreve em `apps/records/database/records.json`, sempre por `RecordStore`/`JsonRecordStore` (mutex, escrita atômica, retry em `EPERM`/`EBUSY`, copy-on-first-write do seed). O seed commitado nunca é alterado. Não escreva esse arquivo a partir de outro código.
- **Estado do Capture**: `captures.json` é próprio do serviço e não é lido pelo Registros. Corrupção falha no boot e o arquivo não é sobrescrito.
- **Schema**: o serviço só acessa seus próprios arquivos e, para o registro, o arquivo compartilhado descrito acima. Não leia dados de outros domínios.
- **E-mail**: publique pela porta `EmailQueuePublisher` de `@veridit/messaging`, com o contrato `Message` e os builders de `@veridit/contracts`. Falha de publicação vira evento `ERROR` e não reverte a conclusão. Os dados do usuário (título, URL, nome) precisam ser escapados pelos builders; não monte HTML com dados de usuário sem escape.
- **Fila em produção**: `QUEUE_PROVIDER=memory` e `filesystem` são bloqueados com `NODE_ENV=production` pelo `@veridit/messaging`. Não contorne essa guarda.
- **URLs**: `http`/`https` com host válido. IP privado ou local é bloqueado por padrão (`CAPTURE_ALLOW_PRIVATE_URLS=false`). Não relaxe essa regra sem decisão registrada.
- **Duração**: `CAPTURE_MAX_DURATION_MINUTES` precisa ser menor que `RESERVATION_TTL_MINUTES` (30), para que o timeout libere a reserva antes de expirar.

## 5. Convenções

- ESM: imports relativos terminam em `.js`.
- DTOs de entrada usam `class-validator` + `class-transformer`.
- Unitários ficam ao lado do código (`src/**/*.spec.ts`); e2e fica em `test/*.e2e-spec.ts` com `vitest.config.e2e.ts`.
- Os scripts de `pretest`, `prebuild` e `pretest:e2e` compilam `@veridit/integrity`, `@veridit/contracts` e `@veridit/messaging` antes. Use `pnpm --filter capture test`, não `vitest` direto, a menos que os pacotes já estejam compilados.
- Dependências são adicionadas só com `pnpm --filter capture add <pacote>`.
- Commits em Conventional Commits, inglês, escopo `capture`, por exemplo `fix(capture): release credits when the engine fails`.

## 6. Fluxo de trabalho

1. Localize o requisito em `docs/diagrams/` e nas ADRs e desvios.
2. Escreva ou atualize testes unitários junto da mudança e os e2e quando o contrato HTTP mudar.
3. Rode `pnpm --filter capture test`, `pnpm --filter capture test:e2e` e `pnpm --filter capture build`. Para o motor real, use `CAPTURE_ENGINE=playwright` após `playwright install chromium`.
4. Lint: `pnpm lint` na raiz.
5. Atualize `README.md` e `PENDING.md` se o comportamento, as rotas, as variáveis ou as pendências mudarem. Atualize `docs/desvios/` se um desvio mudar.
6. Faça commits pequenos, um por mudança lógica.
