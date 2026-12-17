import { Module } from '@nestjs/common';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { EmailQueuePublisher } from '@veridit/messaging';
import {
  ArtifactHasher,
  HmacManifestSigner,
  ManifestSigner,
  Sha256ArtifactHasher,
  SystemTimestampProvider,
  TimestampProvider,
} from '@veridit/integrity';
import { CaptureScreenshotService } from './application/capture-screenshot.service.js';
import { CompleteCaptureService } from './application/complete-capture.service.js';
import { ExpireStaleCapturesService } from './application/expire-stale-captures.service.js';
import { GetCaptureService } from './application/get-capture.service.js';
import { GetCaptureArtifactService } from './application/get-capture-artifact.service.js';
import { InterruptCaptureService } from './application/interrupt-capture.service.js';
import { OpenCaptureSessionService } from './application/open-capture-session.service.js';
import { StartCaptureService } from './application/start-capture.service.js';
import { StartRecordingService } from './application/start-recording.service.js';
import { StopRecordingService } from './application/stop-recording.service.js';
import { CaptureEngine } from './domain/ports/capture-engine.js';
import { ArtifactStorage } from './domain/ports/artifact-storage.js';
import { CaptureRepository } from './domain/ports/capture.repository.js';
import { CaptureSettings } from './domain/ports/capture-settings.js';
import { CreditsGateway } from './domain/ports/credits.gateway.js';
import { IdGenerator } from './domain/ports/id-generator.js';
import { RecordStore } from './domain/ports/record-store.js';
import {
  CAPTURE_CONFIG,
  loadCaptureConfig,
  type CaptureConfig,
} from './infra/config/capture.config.js';
import { CaptureController } from './infra/controllers/capture.controller.js';
import { CaptureExpiryScheduler } from './infra/schedulers/capture-expiry.scheduler.js';
import { CaptureStreamServer } from './infra/stream/capture-stream.server.js';
import { FakeCaptureEngine } from './infra/engine/fake-capture.engine.js';
import { PlaywrightCaptureEngine } from './infra/engine/playwright-capture.engine.js';
import { HttpCreditsGateway } from './infra/gateways/http-credits.gateway.js';
import { ReconcileCreditsService } from './application/reconcile-credits.service.js';
import { ReconciliationScheduler } from './infra/schedulers/reconciliation.scheduler.js';
import { createEmailQueuePublisher } from './infra/queue/email-queue.provider.js';
import { EmailQueueLifecycle } from './infra/queue/email-queue.lifecycle.js';
import { RandomUuidIdGenerator } from './infra/ids/random-uuid-id-generator.js';
import { JsonRecordStore } from './infra/records/json-record-store.js';
import { ReconcileRecordsService } from './application/reconcile-records.service.js';
import { JsonCaptureRepository } from './infra/repositories/json-capture.repository.js';
import { LocalImmutableArtifactStorage } from './infra/storage/local-immutable-artifact-storage.js';

@Module({
  controllers: [CaptureController],
  providers: [
    { provide: CAPTURE_CONFIG, useFactory: () => loadCaptureConfig() },
    {
      provide: CaptureSettings,
      useFactory: (config: CaptureConfig) => ({ allowPrivateUrls: config.allowPrivateUrls }),
      inject: [CAPTURE_CONFIG],
    },
    { provide: IdGenerator, useClass: RandomUuidIdGenerator },
    {
      provide: CaptureRepository,
      useFactory: (config: CaptureConfig) => new JsonCaptureRepository(config.captureDbPath),
      inject: [CAPTURE_CONFIG],
    },
    {
      provide: CaptureEngine,
      useFactory: (config: CaptureConfig) =>
        config.engine === 'playwright'
          ? new PlaywrightCaptureEngine({
              headless: config.playwright.headless,
              timeoutMs: config.playwright.timeoutMs,
              workDirectory: join(tmpdir(), 'veridit-capture-work'),
              fps: config.streamFps,
              allowPrivateUrls: config.allowPrivateUrls,
            })
          : new FakeCaptureEngine(),
      inject: [CAPTURE_CONFIG],
    },
    {
      provide: ArtifactStorage,
      useFactory: (config: CaptureConfig) => new LocalImmutableArtifactStorage(config.storageDir),
      inject: [CAPTURE_CONFIG],
    },
    {
      provide: CreditsGateway,
      useFactory: (config: CaptureConfig) =>
        new HttpCreditsGateway(config.creditsServiceUrl, config.httpTimeoutMs),
      inject: [CAPTURE_CONFIG],
    },
    {
      provide: RecordStore,
      useFactory: (config: CaptureConfig) =>
        new JsonRecordStore(config.recordsDbPath, config.recordsSeedPath),
      inject: [CAPTURE_CONFIG],
    },
    {
      provide: EmailQueuePublisher,
      useFactory: (config: CaptureConfig) => createEmailQueuePublisher(config.queue, console),
      inject: [CAPTURE_CONFIG],
    },
    {
      provide: ManifestSigner,
      useFactory: (config: CaptureConfig) => new HmacManifestSigner(config.integritySecret),
      inject: [CAPTURE_CONFIG],
    },
    { provide: ArtifactHasher, useClass: Sha256ArtifactHasher },
    { provide: TimestampProvider, useClass: SystemTimestampProvider },
    InterruptCaptureService,
    CompleteCaptureService,
    StartCaptureService,
    OpenCaptureSessionService,
    CaptureScreenshotService,
    StartRecordingService,
    StopRecordingService,
    GetCaptureService,
    GetCaptureArtifactService,
    ExpireStaleCapturesService,
    CaptureExpiryScheduler,
    CaptureStreamServer,
    ReconcileCreditsService,
    ReconciliationScheduler,
    ReconcileRecordsService,
    EmailQueueLifecycle,
  ],
})
export class CaptureModule {}
