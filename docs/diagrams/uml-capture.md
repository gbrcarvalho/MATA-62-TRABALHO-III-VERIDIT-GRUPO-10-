# Diagrama UML — Serviço de Captura (REQ 08, 09, 10, 11a e 11b)

```mermaid
classDiagram
    direction TB

    class CaptureController {
        +create(userId, email, name, body) CaptureResponseDto
        +get(userId, id) CaptureResponseDto
        +complete(userId, id) CaptureResponseDto
        +interrupt(userId, id) CaptureResponseDto
    }

    class StartCaptureService {
        +execute(input) Capture
        -captureScreenshot(capture) Capture
        -startVideo(capture) Capture
    }

    class CompleteCaptureService {
        +execute(userId, id) Capture
        +finish(capture, artifact?) Capture
        -seal(capture, artifact) void
        -notifyCompletion(capture) void
    }

    class InterruptCaptureService {
        +execute(userId, id) Capture
        +interrupt(capture, reason) Capture
    }

    class GetCaptureService {
        +execute(userId, id) Capture
    }

    class ExpireStaleCapturesService {
        +execute(maxDurationMinutes) number
    }

    class ReconcileCreditsService {
        +execute() number
    }

    class ReconcileRecordsService {
        +execute() number
    }

    class Capture {
        +id: string
        +userId: string
        +status: CaptureStatus
        +creditState: CreditState
        +recordSynced: boolean
        +reserve(reservationId) void
        +markCapturing() void
        +markSealing() void
        +markCompleted(finishedAt) void
        +markInterrupted(reason) void
        +sealArtifact(artifact, manifest) void
        +markCreditCommitted() void
        +markCommitPending(reason) void
        +markCreditReleased() void
        +markReleasePending(reason) void
        +markCreditUnsettled(reason) void
        +toSnapshot() CaptureSnapshot
    }

    class CaptureStatus {
        <<enumeration>>
        RESERVED
        CAPTURING
        SEALING
        COMPLETED
        INTERRUPTED
    }

    class CreditState {
        <<enumeration>>
        NONE
        RESERVED
        COMMITTED
        COMMIT_PENDING
        RELEASED
        RELEASE_PENDING
        UNSETTLED
    }

    class CaptureRepository {
        <<port>>
        +findById(id) Capture
        +findAll() Capture[]
        +save(capture) void
    }

    class CaptureEngine {
        <<port>>
        +captureScreenshot(id, url) CapturedArtifact
        +startVideo(id, url) void
        +stopVideo(id) CapturedArtifact
        +abortVideo(id) void
    }

    class ArtifactStorage {
        <<port>>
        +put(id, artifact) void
        +read(id, name) Buffer
    }

    class CreditsGateway {
        <<port>>
        +reserve(userId) reservationId
        +commit(userId, reservationId) void
        +release(userId, reservationId) void
    }

    class RecordStore {
        <<port>>
        +save(record) void
        +findById(recordId) EvidenceRecord
    }

    class CaptureSettings {
        <<port>>
        +allowPrivateUrls: boolean
    }

    class IdGenerator {
        <<port>>
        +next() string
    }

    class EmailQueuePublisher {
        <<port from @veridit/messaging>>
        +publish(message) void
        +close() void
    }

    class ManifestSigner {
        <<port from @veridit/integrity>>
        +sign(payload) string
        +verify(payload, signature) boolean
    }

    class ArtifactHasher {
        <<port from @veridit/integrity>>
        +hash(bytes) string
    }

    class TimestampProvider {
        <<port from @veridit/integrity>>
        +now() Date
    }

    class JsonCaptureRepository
    class FakeCaptureEngine
    class PlaywrightCaptureEngine
    class LocalImmutableArtifactStorage
    class HttpCreditsGateway
    class JsonRecordStore
    class CaptureExpiryScheduler
    class ReconciliationScheduler
    class EmailQueueLifecycle

    CaptureController --> StartCaptureService
    CaptureController --> CompleteCaptureService
    CaptureController --> InterruptCaptureService
    CaptureController --> GetCaptureService
    StartCaptureService --> CompleteCaptureService
    StartCaptureService --> InterruptCaptureService
    CompleteCaptureService --> InterruptCaptureService
    ExpireStaleCapturesService --> InterruptCaptureService
    ReconciliationScheduler --> ReconcileCreditsService
    ReconciliationScheduler --> ReconcileRecordsService
    CaptureExpiryScheduler --> ExpireStaleCapturesService
    StartCaptureService ..> Capture
    CompleteCaptureService ..> Capture
    InterruptCaptureService ..> Capture
    Capture --> CaptureStatus
    Capture --> CreditState
    StartCaptureService --> CaptureRepository
    StartCaptureService --> CreditsGateway
    StartCaptureService --> RecordStore
    StartCaptureService --> CaptureEngine
    StartCaptureService --> CaptureSettings
    StartCaptureService --> IdGenerator
    CompleteCaptureService --> ArtifactStorage
    CompleteCaptureService --> EmailQueuePublisher
    CompleteCaptureService --> ManifestSigner
    CompleteCaptureService --> ArtifactHasher
    CompleteCaptureService --> TimestampProvider
    InterruptCaptureService --> CreditsGateway
    JsonCaptureRepository ..|> CaptureRepository
    FakeCaptureEngine ..|> CaptureEngine
    PlaywrightCaptureEngine ..|> CaptureEngine
    LocalImmutableArtifactStorage ..|> ArtifactStorage
    HttpCreditsGateway ..|> CreditsGateway
    JsonRecordStore ..|> RecordStore
    EmailQueueLifecycle --> EmailQueuePublisher
```

> Os serviços de aplicação dependem somente de portas (`domain/ports` e as portas de `@veridit/integrity` e `@veridit/messaging`). Os adaptadores ficam em `infra/` e são escolhidos em `capture.module.ts` por configuração (`CAPTURE_ENGINE`, `QUEUE_PROVIDER`).
