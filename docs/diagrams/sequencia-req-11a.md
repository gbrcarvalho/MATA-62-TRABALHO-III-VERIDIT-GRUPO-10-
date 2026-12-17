# Diagrama de sequência — REQ 11a: Concluir captura de tela

```mermaid
sequenceDiagram
    autonumber
    actor Cliente
    participant G as API Gateway
    participant C as CaptureController
    participant SS as CaptureScreenshotService
    participant E as CaptureEngine
    participant A as ArtifactStorage
    participant CR as CaptureRepository
    participant CP as CompleteCaptureService
    participant I as Integridade (@veridit/integrity)
    participant RS as RecordStore
    participant CG as CreditsGateway

    Cliente->>G: POST /captures/:id/screenshots
    G->>C: POST com X-User-Id
    C->>SS: execute(userId, id)
    SS->>E: screenshot(id) (estado atual da página)
    E-->>SS: PNG
    SS->>A: put(id, screenshot-NNN.png) (write-once)
    SS->>CR: addArtifact e save
    SS-->>C: artefato selado
    C-->>Cliente: 201 com screenshot-NNN.png

    Note over Cliente,CP: Ao concluir (POST /captures/:id/complete)
    Cliente->>G: POST /captures/:id/complete
    G->>CP: POST com X-User-Id
    CP->>E: collectArtifacts + closeSession
    E-->>CP: prints + capture.webm
    CP->>I: sealArtifacts(todos os artefatos, videoMarkers)
    I-->>CP: manifesto assinado
    CP->>RS: save(status 1, dataType IMAGE+VIDEO, nOfImages/nOfVideos)
    CP->>CG: commit(userId, reservationId)
    CG-->>CP: ok (ou COMMIT_PENDING)
    CP-->>Cliente: 200 com artefatos, manifesto e eventos
```

> A etapa de e-mail de confirmação está em [REQ 11b](sequencia-req-11b.md).
