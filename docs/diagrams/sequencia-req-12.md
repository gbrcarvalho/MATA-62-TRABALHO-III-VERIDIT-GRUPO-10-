# Diagrama de sequência — REQ 12: Listar Registros

O API Gateway já faz parte da implementação das rotas de registros: valida o JWT, extrai o `sub` do token e injeta `X-User-Id` na chamada ao Serviço de Registros. O serviço não valida JWT; ele apenas exige o header.

```mermaid
sequenceDiagram
    autonumber
    actor U as Usuário
    participant G as API Gateway
    participant C as RecordsController
    participant S as RecordsService
    participant R as RecordsRepository (mock JSON)

    U->>G: GET /records?page=1&status=COMPLETED (Bearer JWT)
    G->>G: Valida o JWT, extrai o userId e remove X-User-Id vindo do cliente
    alt JWT inválido ou ausente
        G-->>U: 401 Não autenticado
    else JWT válido
        G->>C: GET /records com X-User-Id e query
        alt Cabeçalho X-User-Id ausente
            C-->>G: 401 Não autenticado
            G-->>U: 401 Não autenticado
        else Cabeçalho presente
            alt page ausente ou não numérica
                C-->>G: 400 Requisição inválida
                G-->>U: 400 Requisição inválida
            else page válida
                C->>S: list(userId, query)
                S->>R: findByUser(userId, query)
                R-->>S: Página filtrada de EvidenceRecord (mais recentes primeiro)
                S-->>C: Página de RecordListItemDto
                C-->>G: 200 { items, page, pageSize, total }
                G-->>U: 200 lista paginada
            end
        end
    end
```
