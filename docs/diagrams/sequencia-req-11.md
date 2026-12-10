# Diagrama de sequência — REQ 11a e 11b: Captura de tela e confirmação por e-mail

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
    participant Q as EmailQueuePublisher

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
    CP->>Q: publish(e-mail de captura de tela concluída)
    Q-->>CP: ok (ou evento ERROR)
    CP-->>S: Capture COMPLETED
    S-->>C: Capture
    C-->>Cliente: 201 com artefato, manifesto e eventos
```
