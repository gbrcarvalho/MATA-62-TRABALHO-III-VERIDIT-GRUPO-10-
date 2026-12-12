# Diagrama de sequência — REQ 09: Concluir gravação

```mermaid
sequenceDiagram
    autonumber
    actor Cliente
    participant C as CaptureController
    participant S as CompleteCaptureService
    participant E as CaptureEngine
    participant I as Integridade (@veridit/integrity)
    participant A as ArtifactStorage
    participant RS as RecordStore
    participant CG as CreditsGateway
    participant CR as CaptureRepository

    Cliente->>C: POST /captures/:id/complete (X-User-Id)
    C->>S: execute(userId, id)
    S->>CR: findById(id)
    alt Captura de outro usuário ou inexistente
        S-->>C: CaptureNotFound
        C-->>Cliente: 404
    else Captura própria
        alt Já COMPLETED
            S-->>C: captura atual
            C-->>Cliente: 200 (idempotente)
        else Já INTERRUPTED ou ainda RESERVED
            S-->>C: InvalidCaptureTransition
            C-->>Cliente: 409
        else CAPTURING (vídeo)
            S->>E: stopVideo(id)
            E-->>S: WebM ou MP4
            S->>I: sealArtifacts(artefato, hasher, signer, timestamp)
            I-->>S: manifesto assinado
            S->>A: put(id, artefato) (write-once)
            S->>CR: save(SEALING com manifesto)
            S->>RS: save(status 1, finishedAt)
            alt Registro indisponível
                S-->>C: RecordsUnavailable (captura segue SEALING)
                C-->>Cliente: 502
            else Registro gravado
                S->>CG: commit(userId, reservationId)
                alt Commit ok
                    CG-->>S: 200
                else Indisponível
                    CG-->>S: erro
                    S->>S: creditState = COMMIT_PENDING
                end
                S->>S: markCompleted e publica e-mail
                S->>CR: save(COMPLETED)
                S-->>C: Capture
                C-->>Cliente: 200
            end
        end
    end
```
