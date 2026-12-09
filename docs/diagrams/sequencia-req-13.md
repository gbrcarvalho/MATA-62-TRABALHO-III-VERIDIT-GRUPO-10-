# Diagrama de sequência — REQ 13: Visualizar Registro

O API Gateway já faz parte da implementação das rotas de registros: valida o JWT, extrai o `sub` do token e injeta `X-User-Id` na chamada ao Serviço de Registros. O serviço não valida JWT; ele apenas exige o header.

```mermaid
sequenceDiagram
    autonumber
    actor U as Usuário
    participant G as API Gateway
    participant C as RecordsController
    participant S as RecordsService
    participant R as RecordsRepository (mock JSON)

    U->>G: GET /records/:recordId (Bearer JWT)
    G->>G: Valida o JWT, extrai o userId e remove X-User-Id vindo do cliente
    alt JWT inválido ou ausente
        G-->>U: 401 Não autenticado
    else JWT válido
        G->>C: GET /records/:recordId com X-User-Id
        alt Cabeçalho X-User-Id ausente
            C-->>G: 401 Não autenticado
            G-->>U: 401 Não autenticado
        else Cabeçalho presente
            C->>S: getById(userId, recordId)
            S->>R: findByIdAndUser(recordId, userId)
            alt Registro não existe ou pertence a outro usuário
                R-->>S: undefined
                S-->>C: undefined
                C-->>G: 404 Não encontrado
                G-->>U: 404 Não encontrado
            else Registro do próprio usuário
                R-->>S: EvidenceRecord
                S-->>C: RecordDetailDto
                C-->>G: 200 detalhes
                G-->>U: 200 detalhes
            end
        end
    end
```
