# Diagrama UML de classes: Serviço de Registros (REQ 12 e REQ 13)

```mermaid
classDiagram
    direction LR

    class RecordStatus {
        <<enumeration>>
        IN_PROGRESS
        COMPLETED
        FAILED
    }

    class DataType {
        <<enumeration>>
        IMAGE
        VIDEO
    }

    class EvidenceRecord {
        +string recordId
        +string userId
        +string title
        +string startedAt
        +string finishedAt
        +RecordStatus status
        +List~DataType~ dataType
        +number nOfImages
        +number nOfVideos
    }
    note for EvidenceRecord "finishedAt é opcional: ausente em registros em andamento ou com falha"

    class ListRecordsQuery {
        +number page
        +number pageSize
        +RecordStatus status
    }
    note for ListRecordsQuery "status é opcional. Ordenação fixa por startedAt decrescente"

    class Page~T~ {
        +List~T~ items
        +number page
        +number pageSize
        +number total
    }

    class RecordListItemDto {
        +string recordId
        +string title
        +string startedAt
        +string finishedAt
        +RecordStatus status
        +fromRecord(record) RecordListItemDto
    }

    class RecordDetailDto {
        +string recordId
        +string title
        +string startedAt
        +string finishedAt
        +RecordStatus status
        +List~DataType~ dataType
        +number nOfImages
        +number nOfVideos
        +string userId
        +fromRecord(record) RecordDetailDto
    }
    note for RecordDetailDto "Datas como string ISO 8601 em UTC. userId é o usuário responsável"

    class PaginatedRecordsDto~T~ {
        +List~T~ items
        +number page
        +number pageSize
        +number total
        +fromPage(page, mapItem) PaginatedRecordsDto
    }

    class RecordsController {
        +list(userIdHeader, query) PaginatedRecordsDto~RecordListItemDto~
        +getById(userIdHeader, recordId) RecordDetailDto
    }
    note for RecordsController "Lê X-User-Id, responde 401 se ausente e usa RecordsExceptionFilter"

    class ListRecordsService {
        +execute(userId, query) Page~EvidenceRecord~
    }

    class GetRecordDetailService {
        +execute(userId, recordId) EvidenceRecord
    }

    class RecordsRepository {
        <<abstract>>
        +findPageByUser(userId, query) Page~EvidenceRecord~
        +findByIdAndUser(recordId, userId) EvidenceRecord
    }

    class JsonRecordsRepository {
        -List~EvidenceRecord~ records
    }
    note for JsonRecordsRepository "Implementação mockada com dados de seed. Será trocada por Prisma e PostgreSQL"

    class RecordNotFound {
        <<exception>>
    }

    class InvalidRecordsQuery {
        <<exception>>
    }

    class RecordsExceptionFilter {
        +catch(exception, host) void
    }

    RecordsController --> ListRecordsService : usa
    RecordsController --> GetRecordDetailService : usa
    RecordsController ..> ListRecordsQuery : recebe
    RecordsController ..> PaginatedRecordsDto : devolve
    RecordsController ..> RecordListItemDto : mapeia
    RecordsController ..> RecordDetailDto : mapeia
    RecordsController ..> RecordsExceptionFilter : usa

    ListRecordsService --> RecordsRepository : depende de
    GetRecordDetailService --> RecordsRepository : depende de
    GetRecordDetailService ..> RecordNotFound : lança

    JsonRecordsRepository ..|> RecordsRepository : implementa
    JsonRecordsRepository o-- EvidenceRecord : mantém

    RecordsRepository ..> EvidenceRecord : devolve
    RecordsRepository ..> Page : devolve
    ListRecordsService ..> Page : devolve

    RecordsExceptionFilter ..> RecordNotFound : traduz para 404
    RecordsExceptionFilter ..> InvalidRecordsQuery : traduz para 400

    PaginatedRecordsDto o-- RecordListItemDto : contém

    EvidenceRecord --> RecordStatus
    EvidenceRecord --> DataType
    RecordListItemDto --> RecordStatus
    RecordDetailDto --> RecordStatus
    RecordDetailDto --> DataType
```
