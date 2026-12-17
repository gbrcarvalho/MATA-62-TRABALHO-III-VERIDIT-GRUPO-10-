# Trabalho III - Implementação de 30% do sistema Veridit

Esta é a implementação do sistema Veridit a partir das decisões arquiteturais do grupo 1, conforme registrado na documentação em `/docs/adrs`. Dos 16 requisitos, foram implementados 14 (REQ-01 a REQ-13, com REQ-11 dividido em REQ-11a e REQ-11b), conforme os diagramas em `/docs/diagrams`. A recuperação de senha (REQ-02) tem a API implementada no Serviço de Contas, com proxy no gateway (`/auth/forgot-password` e `/auth/reset-password`) e páginas no web (`/forgot-password` e `/reset-password`).

Por se tratar de uma equipe iniciante, cujos integrantes não dominavam toda a stack utilizada, optou-se por concentrar o desenvolvimento na lógica de negócio, isolando-a da infraestrutura e das características arquiteturais (como persistência e segurança). Por esse motivo, algumas dependências externas foram substituídas por mocks. Essa separação, além de facilitar os testes e a manutenção, permite que a infraestrutura real seja integrada futuramente sem alterações na lógica de negócio.

## Requisitos implementados

| Requisito | Descrição                                         | Diagrama de fluxo                               | Diagrama de sequência                                   |
| --------- | ------------------------------------------------- | ----------------------------------------------- | ------------------------------------------------------- |
| REQ-01    | Cadastrar usuário                                 | [fluxo-req-01](docs/diagrams/fluxo-req-01.md)   | [sequencia-req-01](docs/diagrams/sequencia-req-01.md)   |
| REQ-02    | Recuperar senha (API no Contas; proxy no gateway) | [fluxo-req-02](docs/diagrams/fluxo-req-02.md)   | [sequencia-req-02](docs/diagrams/sequencia-req-02.md)   |
| REQ-03    | Logar no sistema                                  | [fluxo-req-03](docs/diagrams/fluxo-req-03.md)   | [sequencia-req-03](docs/diagrams/sequencia-req-03.md)   |
| REQ-04    | Sair do sistema                                   | [fluxo-req-04](docs/diagrams/fluxo-req-04.md)   | [sequencia-req-04](docs/diagrams/sequencia-req-04.md)   |
| REQ-05    | Comprar créditos                                  | [fluxo-req-05](docs/diagrams/fluxo-req-05.md)   | [sequencia-req-05](docs/diagrams/sequencia-req-05.md)   |
| REQ-06    | Pagar créditos (Mercado Pago ou Pix)              | [fluxo-req-06](docs/diagrams/fluxo-req-06.md)   | [sequencia-req-06](docs/diagrams/sequencia-req-06.md)   |
| REQ-07    | Confirmar pagamento por e-mail                    | [fluxo-req-07](docs/diagrams/fluxo-req-07.md)   | [sequencia-req-07](docs/diagrams/sequencia-req-07.md)   |
| REQ-08    | Iniciar registro                                  | [fluxo-req-08](docs/diagrams/fluxo-req-08.md)   | [sequencia-req-08](docs/diagrams/sequencia-req-08.md)   |
| REQ-09    | Concluir gravação                                 | [fluxo-req-09](docs/diagrams/fluxo-req-09.md)   | [sequencia-req-09](docs/diagrams/sequencia-req-09.md)   |
| REQ-10    | Confirmar gravação por e-mail                     | [fluxo-req-10](docs/diagrams/fluxo-req-10.md)   | [sequencia-req-10](docs/diagrams/sequencia-req-10.md)   |
| REQ-11a   | Concluir captura de tela                          | [fluxo-req-11a](docs/diagrams/fluxo-req-11a.md) | [sequencia-req-11a](docs/diagrams/sequencia-req-11a.md) |
| REQ-11b   | Confirmar captura de tela por e-mail              | [fluxo-req-11b](docs/diagrams/fluxo-req-11b.md) | [sequencia-req-11b](docs/diagrams/sequencia-req-11b.md) |
| REQ-12    | Listar registros realizados                       | [fluxo-req-12](docs/diagrams/fluxo-req-12.md)   | [sequencia-req-12](docs/diagrams/sequencia-req-12.md)   |
| REQ-13    | Visualizar detalhes dos registros realizados      | [fluxo-req-13](docs/diagrams/fluxo-req-13.md)   | [sequencia-req-13](docs/diagrams/sequencia-req-13.md)   |

## Arquitetura

Seguimos o estilo arquitetural (Service-Based Architecture) definida pelo [grupo 1](https://github.com/LucasC-Soares/Veridit/tree/main).

| Serviço                 | Pasta                | Requisitos atendidos                              | Diagrama UML                                            |
| ----------------------- | -------------------- | ------------------------------------------------- | ------------------------------------------------------- |
| Serviço de Contas       | `apps/accounts`      | REQ-01, REQ-02 (API), REQ-03                      | [uml-accounts](docs/diagrams/uml-accounts.md)           |
| Serviço de Registros    | `apps/records`       | REQ-12, REQ-13                                    | [uml-records](docs/diagrams/uml-records.md)             |
| API Gateway             | `apps/api-gateway`   | REQ-04                                            | [uml-api-gateway](docs/diagrams/uml-api-gateway.md)     |
| Serviço de Créditos     | `apps/credits`       | REQ-05, REQ-06, REQ-07                            | [uml-credits](docs/diagrams/uml-credits.md)             |
| Serviço de Captura      | `apps/capture`       | REQ-08, REQ-09, REQ-10, REQ-11a, REQ-11b          | [uml-capture](docs/diagrams/uml-capture.md)             |
| Serviço de Notificações | `apps/notifications` | Suporte a REQ-02, REQ-07, REQ-10 e REQ-11b (fila) | [uml-notifications](docs/diagrams/uml-notifications.md) |

### Integridade (ADR-0009)

| Pacote               | Conteúdo                                                                                                                                          |
| -------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------- |
| `packages/integrity` | SHA-256 por artefato, carimbo de tempo e assinatura HMAC-SHA256 do manifesto, com portas `ArtifactHasher`, `ManifestSigner` e `TimestampProvider` |

O Serviço de Captura usa o pacote para selar cada artefato. A verificação do manifesto é feita pelo mesmo pacote.

### Fila de e-mail (ADR-0012)

| Pacote               | Conteúdo                                                                                                |
| -------------------- | ------------------------------------------------------------------------------------------------------- |
| `packages/contracts` | Contrato `Message`, validação (`parseMessage`) e builders de e-mail com escape de HTML                  |
| `packages/messaging` | Porta `EmailQueuePublisher`, publishers in-memory/RabbitMQ/filesystem, configuração e topologia com DLQ |

O consumo fica em `apps/notifications`. Créditos (confirmação de compra), Contas (reset de senha, com `QUEUE_PROVIDER` diferente de `memory`) e Captura (confirmação de gravação e de captura de tela) já publicam nessa fila. A topologia (exchange `veridit.notifications`, fila `notifications.email`, DLX/DLQ) é declarada pelo código, sem criação manual. Configuração local/cloud, demonstração com MailDev e smoke test estão em [`infrastructure/rabbitmq/README.md`](infrastructure/rabbitmq/README.md). Para demo local sem broker, `QUEUE_PROVIDER=filesystem` grava em um spool (`QUEUE_DIRECTORY`) consumido pelo Notifications; os limites estão no [`README` do serviço](apps/notifications/README.md#filesystem-spool-local).

---

## Quickstart

### Ferramentas necessárias

- Runtime Node.js LTS 26
- Gerenciador de pacotes pnpm

### Baixar e testar

```bash
git clone -b dev --single-branch https://github.com/gbrcarvalho/MATA-62-TRABALHO-III-VERIDIT-GRUPO-10-.git
cd MATA-62-TRABALHO-III-VERIDIT-GRUPO-10-
pnpm install
node ./scripts/create-env.cjs
pnpm dev
```

Acesse **http://localhost:3000** no navegador e entre com as credenciais a seguir:

- e-mail: `joao@example.com`
- senha: `000000`

Você também pode criar sua própria conta, mas lembre-se de que ela será perdida ao reiniciar a aplicação.

O Serviço de Captura (porta `3005`, `CAPTURE_SERVICE_PORT`) exige `INTEGRITY_SIGNING_SECRET` com pelo menos 32 caracteres no `.env` da raiz para selar os artefatos com um segredo próprio; em desenvolvimento, sem essa variável, um segredo de teste é usado com aviso. Veja [`apps/capture/README.md`](apps/capture/README.md) para variáveis, motor Playwright e estados da captura.

### Modo de teste (`pnpm start:test`)

Para testar os requisitos com e-mail, captura real e fila em disco, rode `pnpm start:test` no lugar de `pnpm dev` (os dois usam as mesmas portas, então não rode ao mesmo tempo). O comando:

- sobe o MailDev (SMTP `127.0.0.1:1025`, interface em `http://127.0.0.1:1080`);
- usa a Captura com Playwright (`CAPTURE_ENGINE=playwright`); na primeira vez, instale o navegador com `pnpm --filter capture exec playwright install chromium`;
- usa `QUEUE_PROVIDER=filesystem`, com o spool em `.local-test/queue`;
- sobe o simulador de pagamento em `http://localhost:3010` (`PAYMENT_SIMULATOR_PORT`). No modo de teste, o web usa essa porta em `NEXT_PUBLIC_API_URL`, então o simulador encaminha as requisições HTTP e os upgrades WebSocket (`/captures/:id/stream`) ao gateway (`3009`). A página de confirmação de compras fica em `http://localhost:3010/simulador`;
- guarda capturas e registros em `.local-test/`, separados do desenvolvimento, e apaga essa pasta a cada início, para começar do seed.

A configuração vem de `.env.global.test` (raiz) e `apps/<app>/.env.local.test`, criados pelo `node ./scripts/create-env.cjs` a partir dos modelos `.example`. Nesses arquivos, `NODE_ENV=test` é definido pelo `.env.global.test`, e os scripts `start:test` não o colocam no comando. A exceção é o web: como o Next controla `NODE_ENV`, o `start:test` dele define `VERIDIT_ENV=test`, que faz o `next.config.ts` carregar `.env.global.test`.

---

## Implementação

Status das implementações em relação às decisões arquiteturais (detalhes em `/docs/adrs`):

| ADR      | Título                                                | Status                                                                                                          |
| -------- | ----------------------------------------------------- | --------------------------------------------------------------------------------------------------------------- |
| ADR-0001 | SEGURANÇA                                             | Dívida técnica                                                                                                  |
| ADR-0002 | CONFIABILIDADE                                        | Parcial (captura libera reserva em falha; reconciliação sem broker real)                                        |
| ADR-0003 | DISPONIBILIDADE                                       | Desvio documentado: reserva síncrona no início ([docs/desvios](docs/desvios/README.md))                         |
| ADR-0005 | ESTILO ARQUITETURAL BASEADO EM SERVIÇOS               | Seguido                                                                                                         |
| ADR-0006 | DB COMPARTILHADO COM ESQUEMA POR DOMÍNIO              | Desvio documentado: registros compartilhados entre Captura e Registros ([docs/desvios](docs/desvios/README.md)) |
| ADR-0007 | AUTENTICAÇÃO CENTRALIZADA NO GATEWAY COM TOKENS       | Seguido (revogação e reset em memória)                                                                          |
| ADR-0009 | INTEGRIDADE DOS ARTEFATOS COM HASH E CARIMBO DE TEMPO | Parcial (SHA-256 e HMAC em `packages/integrity`; carimbo do servidor, sem RFC 3161)                             |
| ADR-0010 | CAPTURA EXECUTADA NO SERVIDOR                         | Parcial (motor fake e Playwright em `apps/capture`; isolamento de processo pendente)                            |
| ADR-0011 | DÉBITO DE CRÉDITOS NA CONCLUSÃO DO REGISTRO           | Desvio documentado: débito pode ficar pendente após a conclusão ([docs/desvios](docs/desvios/README.md))        |
| ADR-0012 | NOTIFICAÇÕES POR FILA DE TAREFAS                      | Parcial (produtores de Créditos, Contas e Captura; retry/idempotência pendentes)                                |

---

As pendências que atravessam mais de um serviço (persistência, revogação de tokens, rate limiting, webhook de pagamento e fila em produção) estão em [PENDING.md](PENDING.md). Cada serviço mantém o seu `PENDING.md` em `apps/<serviço>/`.

## Componentes candidatos e implementação

| Componente              | Responsabilidade                                               | Implementação nesta entrega                                                                                                                                                      |
| ----------------------- | -------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Serviço de Contas       | Cadastro, autenticação e recuperação de senha                  | `apps/accounts`                                                                                                                                                                  |
| Serviço de Registros    | Consulta dos registros realizados pelo usuário                 | `apps/records`                                                                                                                                                                   |
| Serviço de Notificações | Envio de e-mails de confirmação                                | `apps/notifications` (consumo e envio; producers de Créditos, Contas e Captura integrados)                                                                                       |
| Serviço de Captura      | Captura de tela e gravação executadas no servidor              | `apps/capture` (sessão interativa via WebSocket, prints numerados, vídeo marcado, selagem, créditos e e-mail; proxy HTTP/WS no gateway e página `/records/[id]/gravacao` no web) |
| Serviço de Créditos     | Compra, reserva e débito de créditos                           | `apps/credits` (implementado parcialmente; infraestrutura em memória)                                                                                                            |
| API Gateway (UI)        | Ponto de entrada, validação de tokens e encerramento de sessão | `apps/api-gateway`                                                                                                                                                               |
| Frontend                | Interface do cliente                                           | `apps/web`                                                                                                                                                                       |
| Fila de E-mail          | Desacoplar o envio de e-mails                                  | Contrato, builders, publishers e DLQ em `packages/`; producers de Créditos/Contas e consumer em `apps/notifications`                                                             |

**Tecnologias:** Node.js LTS 26, TypeScript, NestJS, Next.js (React)

---

## Uso de ferramentas de IA

Utilizamos ferramentas de IA como guia para a implementação do projeto de acordo com as decisões arquiteturais, fornecendo apoio na tomada de decisão em relação estrutura de diretórios, organização do repositório, stack de desenvolvimento e design de código. Alguns trechos de códigos foram gerados pela IA, principalmente os testes e diagramas(mermaid), revisados pela equipe.

## Integrantes

- Antonio Barreto
- Gabriel Carvalho
- Larissa Conrado
- Pedro Marcos
- Rafael Souza
