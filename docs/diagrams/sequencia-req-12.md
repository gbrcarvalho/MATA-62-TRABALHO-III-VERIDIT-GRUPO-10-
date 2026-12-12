# Diagrama de sequência — REQ 12: Listar Registros

O API Gateway já faz parte da implementação das rotas de registros: valida o JWT, extrai o `sub` do token e injeta `X-User-Id` na chamada ao Serviço de Registros. O serviço não valida JWT; ele apenas exige o header.

```mermaid
sequenceDiagram
    autonumber
    actor U as Usuário
    participant G as API Gateway
    participant C as RecordsController
    participant S as ListRecordsService
    participant R as RecordsRepository (porta)
    participant J as JsonRecordsRepository (seed)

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
            C->>C: parseListRecordsQuery(query)<br/>page obrigatória, pageSize padrão 10
            alt page ausente ou não numérica
                C-->>G: 400 Requisição inválida (InvalidRecordsQuery)
                G-->>U: 400 Requisição inválida
            else page válida
                C->>S: execute(userId, ListRecordsQuery)
                S->>R: findPageByUser(userId, query)
                R->>J: consulta o seed em memória
                J-->>R: registros do usuário
                R-->>S: Page de EvidenceRecord<br/>(filtrado por usuário/status, ordenado por startedAt desc)
                S-->>C: Page de EvidenceRecord
                C->>C: PaginatedRecordsDto.fromPage(page, RecordListItemDto.fromRecord)
                C-->>G: 200 { items, page, pageSize, total }
                G-->>U: 200 lista paginada
            end
        end
    end
```
