# Desvio da ADR-011: débito pendente após a conclusão da captura

- Status: Ativo
- ADR desviada: [ADR-011 — Créditos reservados no início e debitados na conclusão](../adrs/ADR011.md)
- Relacionadas: ADR-003 (disponibilidade), [DESVIO-ADR003-reserva-sincrona](DESVIO-ADR003-reserva-sincrona.md)

## Contexto

A ADR-011 define que o crédito é reservado no início, debitado na conclusão e liberado em caso de falha. A ADR-003 exige que a captura não seja perdida por indisponibilidade de outros serviços.

Na conclusão, o artefato é selado e gravado de forma write-once. Se o Créditos estiver indisponível nesse momento, uma falha no débito não pode descartar um artefato já capturado, porque o conteúdo pode sumir da web.

## Decisão desviada

- Na conclusão, o artefato e o registro são sempre salvos, mesmo que o commit da reserva falhe.
- Se o commit falhar por indisponibilidade, timeout ou erro, a captura fica `COMPLETED` com `creditState = COMMIT_PENDING`.
- Um job de reconciliação (`CreditReconciliationScheduler`) tenta o commit novamente a cada 5 minutos.
- Se o Créditos responder `404` (reserva expirada ou inexistente), o estado vira `UNSETTLED`, sem retry automático, com evento registrado para revisão manual.
- Na interrupção, a liberação segue o mesmo padrão: falha vira `RELEASE_PENDING` e é reconciliada.

## Motivo

- Preservar o artefato, que é o valor do produto (ADR-003).
- Evitar que a indisponibilidade do Créditos após a captura gere perda de evidência.

## Riscos

- Um usuário pode concluir uma captura sem que o débito seja confirmado no momento da conclusão.
- A reserva expira após 30 minutos (padrão). Se a reconciliação não resolver antes, o débito vira `UNSETTLED` e precisa de tratamento manual.
- Pendências podem se acumular se o Créditos ficar fora por muito tempo.

## Mitigação

- Reconciliação periódica com intervalo configurável (`CAPTURE_RECONCILE_INTERVAL_MINUTES`, padrão 5).
- `CAPTURE_MAX_DURATION_MINUTES` menor que `RESERVATION_TTL_MINUTES` para que o timeout libere a reserva antes de expirar.
- Estados `COMMIT_PENDING`, `RELEASE_PENDING` e `UNSETTLED` visíveis na resposta da captura e na trilha de eventos.
- Lock de arquivo (`captures.lock`) para que apenas uma instância execute a reconciliação.
- Testes de falha do Créditos na conclusão, na interrupção e de reserva expirada.

## Condição de saída

- Um Créditos com API de reconciliação idempotente, ou
- A reserva assíncrona com outbox descrita em [DESVIO-ADR003](DESVIO-ADR003-reserva-sincrona.md), de modo que o débito seja confirmado antes da captura, ou
- A definição, com o time de produto, de como cobrar ou estornar pendências `UNSETTLED`.

Enquanto isso não ocorrer, o desvio permanece ativo.
