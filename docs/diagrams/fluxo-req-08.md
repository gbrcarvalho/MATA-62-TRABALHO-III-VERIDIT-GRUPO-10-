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
    Q --> R[/"502 Registros indisponíveis"/]
    R --> Z
    P -- "Sim" --> S[/"201 com captura RESERVED, artefatos vazios e registro em andamento"/]
    S --> T["Web abre /records/[id]/gravacao"]
    T --> U["Cliente conecta ao WebSocket /captures/:id/stream e envia { token }"]
    U --> V{"Gateway valida token (assinatura, claims e revogação)?"}
    V -- "Não" --> W[/"WebSocket fecha 4401"/]
    W --> Z
    V -- "Sim" --> X["Gateway conecta ao Captura com X-User-Id/Email/Name derivados do token"]
    X --> Y{"Dono da captura e estado permitem abrir sessão?"}
    Y -- "Não" --> Y1[/"Captura fecha WebSocket 4404/4409"/]
    Y1 --> Z
    Y -- "Sim" --> Y2["Abre (ou reanexa) a sessão Chromium, marca CAPTURING na primeira abertura"]
    Y2 --> Y3["Envia JSON session e quadros JPEG; recebe inputs mouse/key/text"]
    Y3 --> Y4["Usuário interage, tira prints e marca o trecho de gravação até concluir (REQ 09/11a) ou expirar"]
    Y4 --> Z
```

> A reserva é síncrona por decisão registrada no desvio da ADR-003 (`docs/desvios/DESVIO-ADR003-reserva-sincrona.md`). A captura nunca começa sem saldo reservado (ADR-011). `type` continua aceito no DTO por compatibilidade, mas não decide mais o comportamento: a sessão pode produzir prints e vídeo.
