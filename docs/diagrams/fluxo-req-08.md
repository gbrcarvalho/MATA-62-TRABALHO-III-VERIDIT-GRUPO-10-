# Fluxo — REQ 08: Iniciar registro

```mermaid
flowchart TD
    A([Início]) --> B["Cliente envia POST /captures com url, title e type"]
    B --> C{"X-User-Id, X-User-Email e X-User-Name presentes e válidos?"}
    C -- "Não" --> D[/"401 Não autenticado"/]
    D --> Z([Fim])
    C -- "Sim" --> E["ValidationPipe valida CreateCaptureDto"]
    E --> F{"Dados válidos?"}
    F -- "Não" --> G[/"400 Bad Request"/]
    G --> Z
    F -- "Sim" --> H{"URL http(s) pública?"}
    H -- "Não" --> I[/"400 URL inválida"/]
    I --> Z
    H -- "Sim" --> J["Reserva 1 crédito no Serviço de Créditos (síncrono)"]
    J --> K{"Resultado da reserva"}
    K -- "Saldo insuficiente (422)" --> L[/"422 Saldo insuficiente; nada é persistido"/]
    L --> Z
    K -- "Créditos indisponível" --> M[/"502 Créditos indisponível; nada é persistido"/]
    M --> Z
    K -- "Reserva criada" --> N["Cria a captura em RESERVED e persiste em captures.json"]
    N --> O["Grava o registro em andamento no JSON compartilhado (status 0)"]
    O --> P{"Registro gravado?"}
    P -- "Não" --> Q["Interrompe a captura e libera a reserva"]
    Q --> R[/"502 Registros indisponível"/]
    R --> Z
    P -- "Sim" --> S["Transição para CAPTURING"]
    S --> T{"type"}
    T -- "SCREENSHOT" --> U["Motor captura a tela e segue para a conclusão (REQ 11a)"]
    T -- "VIDEO" --> V["Motor inicia a gravação"]
    U --> W{"Falha do motor?"}
    W -- "Sim" --> X["INTERRUPTED e libera a reserva"]
    W -- "Não" --> Y[/"201 Created com status COMPLETED"/]
    X --> AA[/"201 Created com status INTERRUPTED"/]
    V --> AB{"Falha ao iniciar?"}
    AB -- "Sim" --> X
    AB -- "Não" --> AC[/"201 Created com status CAPTURING"/]
    Y --> Z
    AA --> Z
    AC --> Z
```

> A reserva é síncrona por decisão registrada no desvio da ADR-003 (`docs/desvios/DESVIO-ADR003-reserva-sincrona.md`). A captura nunca começa sem saldo reservado (ADR-011).
