# Sequência — Imagem do registro (provisória)

Complementa `sequencia-req-13.md`, que cobre só o detalhe. Hoje a imagem não passa pelo Serviço de Registros: o web chama a Captura pelo gateway, e a Captura lê o artefato no próprio storage. O id do registro é o id da captura. Esta rota é provisória até o Registros servir a imagem (ver `apps/records/PENDING.md`, seção 9).

```mermaid
sequenceDiagram
    actor U as Usuário
    participant W as Web
    participant G as API Gateway
    participant C as Captura
    participant S as Storage (Captura)

    U->>W: abre o detalhe do registro
    W->>G: GET /captures/:id/artifact (Bearer)
    G->>G: AuthGuard + injeta X-User-Id
    G->>C: GET /captures/:id/artifact
    C->>C: findOwnedCapture (404 se não for do usuário)
    alt Captura sem imagem
        C-->>G: 404 ArtifactNotFound
        G-->>W: 404
        W-->>U: Imagem indisponível
    else Imagem existente
        C->>S: read(captureId, nome)
        S-->>C: bytes
        C-->>G: 200 image/png
        G-->>W: 200 image/png (binário)
        W-->>U: exibe a imagem (blob)
    end
```
