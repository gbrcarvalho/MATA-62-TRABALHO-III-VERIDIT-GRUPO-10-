# Fluxo — REQ 11a: Concluir captura de tela

```mermaid
flowchart TD
    A([Início]) --> B["Sessão interativa aberta (REQ 08)"]
    B --> C["Usuário clica em Captura de tela na página /records/[id]/gravacao"]
    C --> D["Cliente envia POST /captures/:id/screenshots"]
    D --> E{"X-User-Id presente e dono da captura?"}
    E -- "Não" --> F[/"401/404"/]
    F --> Z([Fim])
    E -- "Sim" --> G{"Sessão ativa e em estado não terminal?"}
    G -- "Não" --> H[/"409"/]
    H --> Z
    G -- "Sim" --> I["Motor tira print PNG do estado atual da página"]
    I --> J{"Print obtido?"}
    J -- "Não" --> K[/"502 falha do motor"/]
    K --> Z
    J -- "Sim" --> L["Grava o PNG write-once como screenshot-NNN.png e adiciona aos artefatos"]
    L --> M[/"201 com o artefato; o registro recebe dataType IMAGE ao concluir"/]
    M --> Z
```

> Os prints são acumulados na captura (`screenshot-001.png`, `screenshot-002.png`, …) e selados junto com o vídeo no `POST /captures/:id/complete`, onde o registro passa a `COMPLETED` com `nOfImages`/`nOfVideos` derivados dos artefatos. O envio do e-mail de confirmação está descrito em [REQ 11b](fluxo-req-11b.md).
