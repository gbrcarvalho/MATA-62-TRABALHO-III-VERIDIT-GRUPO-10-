# Diagrama de sequência — REQ 11a: Concluir captura de tela

```mermaid
sequenceDiagram
    autonumber
    actor Cliente
    participant C as CaptureController
    participant S as StartCaptureService
    participant E as CaptureEngine
    participant CP as CompleteCaptureService
    participant I as Integridade (@veridit/integrity)
    participant A as ArtifactStorage
    participant RS as RecordStore
    participant CG as CreditsGateway

    Cliente->>C: POST /captures (type SCREENSHOT)
    C->>S: execute(input)
    S->>CG: reserve(userId)
    CG-->>S: reservationId
    S->>RS: save(status 0)
    S->>E: captureScreenshot(id, url)
    E-->>S: PNG (capture.png)
    S->>CP: finish(captura, PNG)
    CP->>I: sealArtifacts(PNG, hasher, signer, timestamp)
    I-->>CP: manifesto
    CP->>A: put(id, PNG)
    CP->>RS: save(status 1)
    CP->>CG: commit(userId, reservationId)
    CG-->>CP: ok (ou COMMIT_PENDING)
    CP-->>S: Capture COMPLETED
    S-->>C: Capture
    C-->>Cliente: 201 com artefato, manifesto e eventos
```

> A etapa de e-mail de confirmação está em [REQ 11b](sequencia-req-11b.md).
