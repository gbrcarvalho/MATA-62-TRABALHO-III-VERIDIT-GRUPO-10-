# Diagrama de sequência — REQ 08: Iniciar registro

O API Gateway aparece para mostrar de onde vêm os headers de identidade: ele faz proxy de `POST /captures` e injeta `X-User-Id`, `X-User-Email` e `X-User-Name` a partir do token.

```mermaid
sequenceDiagram
    autonumber
    actor Cliente
    participant G as API Gateway (futuro)
    participant C as CaptureController
    participant S as StartCaptureService
    participant CR as CaptureRepository (captures.json)
    participant CG as CreditsGateway (HTTP)
    participant RS as RecordStore (records.json)
    participant E as CaptureEngine

    Cliente->>G: POST /captures (url, title, type)
    G-->>C: POST /captures com X-User-Id, X-User-Email, X-User-Name
    C->>C: Valida headers e CreateCaptureDto
    C->>S: execute(input)
    S->>S: Valida title e URL pública
    S->>CG: reserve(userId)
    alt Saldo insuficiente
        CG-->>S: 422
        S-->>C: InsufficientCredits
        C-->>Cliente: 422 (nada persistido)
    else Créditos indisponível
        CG-->>S: erro ou timeout
        S-->>C: CreditsUnavailable
        C-->>Cliente: 502 (nada persistido)
    else Reserva criada
        CG-->>S: reservationId
        S->>CR: save(captura RESERVED)
        S->>RS: save(status 0, finishedAt vazio)
        alt Registro indisponível
            S->>CR: save(captura INTERRUPTED, reserva liberada)
            S-->>C: RecordsUnavailable
            C-->>Cliente: 502
        else Registro gravado
            S->>CR: save(captura CAPTURING)
            S->>E: startVideo (VIDEO) ou captureScreenshot (SCREENSHOT)
            S-->>C: Capture
            C-->>Cliente: 201 CaptureResponseDto
        end
    end
```
