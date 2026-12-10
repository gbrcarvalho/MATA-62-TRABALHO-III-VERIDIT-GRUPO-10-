# Desvio da ADR-003: reserva síncrona de créditos no início da captura

- Status: Ativo
- ADR desviada: [ADR-003 — Disponibilidade](../adrs/ADR003.md)
- Relacionadas: ADR-011 (créditos reservados no início e debitados na conclusão), ADR-002

## Contexto

A ADR-003 exige que seja possível fazer um artefato a qualquer momento, sem ponto único de falha no caminho de captura. A ADR-011 exige que o crédito seja reservado no início do registro, para que nenhuma captura seja feita sem saldo.

A reserva acontece no Serviço de Créditos. Se a Captura chamar esse serviço de forma síncrona no início, a indisponibilidade do Créditos bloqueia o início da captura.

## Decisão desviada

- `POST /captures` chama `POST /credits/reservations` de forma **síncrona**, antes de persistir qualquer dado da captura.
- Se o Créditos estiver indisponível, der timeout ou responder erro inesperado, a Captura responde `502` (`CreditsUnavailable`) e não persiste nada.
- Se o Créditos responder `422`, a Captura responde `422` (`InsufficientCredits`) e não persiste nada.

## Motivo

- Garantir a ADR-011: captura somente com saldo reservado.
- Evitar uma fila de reserva na Captura nesta entrega, que exigiria reconciliação de capturas feitas sem saldo garantido.

## Riscos

- Durante a indisponibilidade do Créditos, o usuário não consegue iniciar capturas. Isso pode fazer perder um conteúdo que sumiria rapidamente, o que é exatamente o risco que a ADR-003 descreve.
- Timeouts longos somam latência ao início.

## Mitigação

- Timeout curto configurado por `HTTP_TIMEOUT_MS` (padrão 5000 ms).
- Resposta `502` clara, sem persistir estado parcial, para que o cliente possa tentar de novo.
- Falha ao gravar o registro depois da reserva libera a reserva (ou marca `RELEASE_PENDING`).
- O fluxo de conclusão e interrupção não depende do Créditos para salvar o artefato (ver [DESVIO-ADR011](DESVIO-ADR011-debito-pendente.md)).

## Condição de saída

Trocar a reserva síncrona por uma reserva assíncrona na Captura, com outbox local e reconciliação, mantendo a garantia de saldo antes de capturar (por exemplo, um limite de crédito local aprovado pelo Créditos). Enquanto isso não ocorrer, o desvio permanece ativo e a indisponibilidade do Créditos bloqueia o início.
