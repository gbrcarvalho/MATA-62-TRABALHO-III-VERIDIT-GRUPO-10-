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
    G -- "RESERVED sem sessão" --> J["Sem artefatos: interrompe e libera a reserva"]
    J --> J1[/"409 Sem artefatos"/]
    J1 --> Z
    G -- "CAPTURING/SEALING" --> K["Coleta prints já adicionados e fecha a sessão (devolve WebM)"]
    K --> L{"Existem artefatos?"}
    L -- "Não" --> J
    L -- "Sim" --> M["Transição para SEALING"]
    M --> N["Calcula SHA-256, carimbo e HMAC do manifesto com videoMarkers"]
    N --> O{"Selagem e gravação write-once ok?"}
    O -- "Não" --> P["Interrupta e libera a reserva"]
    P --> Q[/"500 Falha de integridade ou armazenamento"/]
    Q --> Z
    O -- "Sim" --> R["Grava o registro como COMPLETED (status 1), derivando dataType e contagens dos artefatos"]
    R --> S{"Registro gravado?"}
    S -- "Não" --> T[/"502 Registros indisponível; captura continua SEALING e pode ser repetida"/]
    T --> Z
    S -- "Sim" --> U["Tenta commit da reserva"]
    U --> V{"Commit confirmado?"}
    V -- "Sim" --> X["creditState COMMITTED"]
    V -- "Não, indisponível" --> Y["creditState COMMIT_PENDING; reconciliação tenta depois"]
    V -- "Não, reserva inexistente ou liquidada" --> Y2["creditState UNSETTLED; revisão manual"]
    X --> AA["Publica e-mail de conclusão (REQ 10 ou 11b)"]
    Y --> AA
    Y2 --> AA
    AA --> AB["Transição para COMPLETED"]
    AB --> AC[/"200 OK com artefatos, manifesto, videoMarkers, creditState e eventos"/]
    AC --> Z
```

> Falhas do Créditos nunca revertem a captura: os artefatos e o registro são mantidos e o débito fica pendente (`docs/desvios/DESVIO-ADR011-debito-pendente.md`). O timeout de `CAPTURE_MAX_DURATION_MINUTES` executa automaticamente o mesmo fluxo de conclusão (ou interrompe e libera, se não houver artefatos).
