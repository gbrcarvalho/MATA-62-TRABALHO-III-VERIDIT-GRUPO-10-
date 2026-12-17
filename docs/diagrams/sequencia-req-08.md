# Diagrama de sequência — REQ 08: Iniciar registro

O API Gateway faz proxy de `POST /captures` e do WebSocket `/captures/:id/stream`, injetando `X-User-Id`, `X-User-Email` e `X-User-Name` a partir do token. A sessão interativa é aberta na primeira conexão WebSocket autenticada.

```mermaid
sequenceDiagram
    autonumber
    actor Cliente
    participant G as API Gateway
    participant C as CaptureController
    participant S as StartCaptureService
    participant CR as CaptureRepository (captures.json)
    participant CG as CreditsGateway (HTTP)
    participant RS as RecordStore (records.json)
    participant WS as CaptureStreamServer
    participant OS as OpenCaptureSessionService
    participant E as CaptureEngine

    Cliente->>G: POST /captures (url, title, type)
    G->>C: POST /captures com X-User-Id, X-User-Email, X-User-Name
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
        S->>CR: save(captura RESERVED com reserva)
        S->>RS: save(status 0, finishedAt vazio)
        alt Registro indisponível
            S->>CR: save(captura INTERRUPTED, reserva liberada)
            S-->>C: RecordsUnavailable
            C-->>Cliente: 502
        else Registro gravado
            S-->>C: Capture RESERVED
            C-->>Cliente: 201 CaptureResponseDto (artifacts vazios)
        end
    end

    Cliente->>G: WS /captures/:id/stream
    Cliente->>G: { token }
    G->>G: Verifica JWT e revogação (mesmo AuthGuard)
    G->>WS: WS com X-User-* derivados do token
    WS->>OS: execute(userId, captureId)
    OS->>E: openSession(captureId, url) (reusa sessão existente)
    E-->>OS: RemoteBrowserSession (viewport 1280x720)
    OS->>CR: save(CAPTURING + sessionStartedAt) na primeira abertura
    WS-->>Cliente: { type: 'session', captureId, viewport, sessionStartedAt, elapsedMs, maxDurationMs, videoMarkers }
    loop Transmissão
        E-->>WS: quadro JPEG (screencast)
        WS-->>Cliente: binário JPEG
        Cliente->>WS: mouse/key/text
        WS->>E: applyInput (validado e com rate limit)
    end
```

> Desconexões não encerram a sessão: reconectar anexa à mesma sessão até o limite de `CAPTURE_MAX_DURATION_MINUTES` contado desde a primeira conexão. O Captura confia nos headers `X-User-*` injetados pelo gateway.
