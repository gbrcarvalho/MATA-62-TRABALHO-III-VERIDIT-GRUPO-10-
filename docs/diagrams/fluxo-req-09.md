# Fluxo — REQ 09: Concluir gravação

```mermaid
flowchart TD
    A([Início]) --> B["Cliente envia POST /captures/:id/complete"]
    B --> C{"X-User-Id presente?"}
    C -- "Não" --> D[/"401 Não autenticado"/]
    D --> Z([Fim])
    C -- "Sim" --> E{"Captura existe e pertence ao usuário?"}
    E -- "Não" --> F[/"404 Captura não encontrada"/]
    F --> Z
    E -- "Sim" --> G{"Estado da captura"}
    G -- "COMPLETED" --> H[/"200 Idempotente, sem novo commit"/]
    H --> Z
    G -- "INTERRUPTED" --> I[/"409 Transição inválida"/]
    I --> Z
    G -- "RESERVED" --> I
    G -- "CAPTURING" --> J["Motor encerra a gravação e devolve o WebM ou MP4"]
    G -- "SEALING com manifesto" --> P
    J --> K{"Motor respondeu?"}
    K -- "Não" --> L["INTERRUPTED e libera a reserva"]
    L --> M[/"502 Falha do motor"/]
    M --> Z
    K -- "Sim" --> N["Transição para SEALING"]
    N --> O["Calcula SHA-256, carimbo e HMAC do manifesto"]
    O --> Q{"Selagem e gravação write-once ok?"}
    Q -- "Não" --> R["INTERRUPTED e libera a reserva"]
    R --> S[/"500 Falha de integridade ou armazenamento"/]
    S --> Z
    Q -- "Sim" --> P["Grava o registro como COMPLETED (status 1)"]
    P --> T{"Registro gravado?"}
    T -- "Não" --> U[/"502 Registros indisponível; captura continua SEALING e pode ser repetida"/]
    U --> Z
    T -- "Sim" --> V["Tenta commit da reserva"]
    V --> W{"Commit confirmado?"}
    W -- "Sim" --> X["creditState COMMITTED"]
    W -- "Não, indisponível" --> Y["creditState COMMIT_PENDING; reconciliação tenta depois"]
    W -- "Não, reserva inexistente ou liquidada" --> Y2["creditState UNSETTLED; revisão manual"]
    X --> AA["Publica e-mail de conclusão (REQ 10 ou 11b)"]
    Y --> AA
    Y2 --> AA
    AA --> AB["Transição para COMPLETED"]
    AB --> AC[/"200 OK com artefato, manifesto, creditState e eventos"/]
    AC --> Z
    P --> Z
```

> Falhas do Créditos nunca revertem a captura: o artefato e o registro são mantidos e o débito fica pendente (`docs/desvios/DESVIO-ADR011-debito-pendente.md`).
