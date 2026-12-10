# Fluxo — REQ 11a e 11b: Concluir captura de tela e confirmar por e-mail

```mermaid
flowchart TD
    A([Início]) --> B["Captura SCREENSHOT iniciada (REQ 08)"]
    B --> C["Motor captura a página inteira em PNG"]
    C --> D{"Captura obtida?"}
    D -- "Não" --> E["INTERRUPTED e libera a reserva; resposta 201 com status INTERRUPTED"]
    E --> Z([Fim])
    D -- "Sim" --> F["Transição para SEALING"]
    F --> G["Calcula SHA-256, carimbo e HMAC do manifesto"]
    G --> H["Grava o PNG em armazenamento write-once"]
    H --> I["Grava o registro como COMPLETED (status 1)"]
    I --> J{"Registro gravado?"}
    J -- "Não" --> K[/"502; captura em SEALING, repetível por POST /complete"/]
    K --> Z
    J -- "Sim" --> L["Tenta commit da reserva"]
    L --> M{"Commit confirmado?"}
    M -- "Sim" --> N["creditState COMMITTED"]
    M -- "Não" --> O["creditState COMMIT_PENDING; reconciliação"]
    N --> P["Publica e-mail: Captura de tela concluída — título (REQ 11b)"]
    O --> P
    P --> Q["Transição para COMPLETED"]
    Q --> R[/"201 Created com status COMPLETED, manifesto e eventos"/]
    R --> Z
```

> Para captura de tela, a conclusão ocorre no mesmo `POST /captures` (sem `complete` separado). O manifesto assinado permite verificar que o PNG não foi alterado (ADR-009).
