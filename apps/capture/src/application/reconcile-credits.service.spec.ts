import { HmacManifestSigner, Sha256ArtifactHasher } from '@veridit/integrity';
import { InMemoryEmailQueuePublisher } from '@veridit/messaging';
import { beforeEach, describe, expect, it } from 'vitest';
import { CaptureStatus, CaptureType, CreditState } from '../domain/enums.js';
import { FakeCaptureEngine } from '../infra/engine/fake-capture.engine.js';
import { InMemoryArtifactStorage } from '../infra/storage/in-memory-artifact-storage.js';
import { InMemoryCaptureRepository } from '../infra/repositories/in-memory-capture.repository.js';
import { InMemoryCreditsGateway } from '../infra/gateways/in-memory-credits.gateway.js';
import { InMemoryRecordStore } from '../infra/records/in-memory-record-store.js';
import { FixedTimestampProvider, SequenceIdGenerator } from '../../test/support/fixtures.js';
import { CompleteCaptureService } from './complete-capture.service.js';
import { InterruptCaptureService } from './interrupt-capture.service.js';
import { OpenCaptureSessionService } from './open-capture-session.service.js';
import { ReconcileCreditsService } from './reconcile-credits.service.js';
import { StartCaptureService, type StartCaptureInput } from './start-capture.service.js';

const SECRET = 'test-integrity-secret-with-at-least-32-chars';

const videoInput: StartCaptureInput = {
  userId: 'user-1',
  userEmail: 'user@example.com',
  userName: 'Usuário',
  url: 'https://exemplo.com',
  title: 'Gravação',
  type: CaptureType.VIDEO,
};

describe('ReconcileCreditsService', () => {
  let captures: InMemoryCaptureRepository;
  let credits: InMemoryCreditsGateway;
  let start: StartCaptureService;
  let openSession: OpenCaptureSessionService;
  let complete: CompleteCaptureService;
  let interrupt: InterruptCaptureService;
  let reconcile: ReconcileCreditsService;

  beforeEach(() => {
    captures = new InMemoryCaptureRepository();
    credits = new InMemoryCreditsGateway();
    const engine = new FakeCaptureEngine();
    const records = new InMemoryRecordStore();

    interrupt = new InterruptCaptureService(captures, engine, credits, records);
    complete = new CompleteCaptureService(
      captures,
      engine,
      new InMemoryArtifactStorage(),
      credits,
      records,
      new InMemoryEmailQueuePublisher({ warn: () => {} }),
      new HmacManifestSigner(SECRET),
      new Sha256ArtifactHasher(),
      new FixedTimestampProvider(),
      interrupt,
    );
    start = new StartCaptureService(
      { allowPrivateUrls: false },
      new SequenceIdGenerator(),
      captures,
      credits,
      records,
      interrupt,
    );
    openSession = new OpenCaptureSessionService(captures, engine);
    reconcile = new ReconcileCreditsService(captures, credits);
  });

  async function startedAndOpen() {
    const started = await start.execute(videoInput);
    await openSession.execute('user-1', started.id);

    return started;
  }

  it('confirma o débito pendente quando o Créditos volta', async () => {
    const started = await startedAndOpen();
    credits.setUnavailable(true);
    await complete.execute('user-1', started.id);
    credits.setUnavailable(false);

    expect(await reconcile.execute()).toBe(1);
    expect((await captures.findById(started.id))?.creditState).toBe(CreditState.COMMITTED);
  });

  it('mantém o débito pendente enquanto o Créditos continua fora', async () => {
    const started = await startedAndOpen();
    credits.setUnavailable(true);
    await complete.execute('user-1', started.id);

    expect(await reconcile.execute()).toBe(0);
    expect((await captures.findById(started.id))?.creditState).toBe(CreditState.COMMIT_PENDING);
  });

  it('marca como não liquidado quando a reserva expirou', async () => {
    const started = await startedAndOpen();
    credits.setUnavailable(true);
    await complete.execute('user-1', started.id);
    credits.setUnavailable(false);
    credits.expire(started.reservationId!);

    await reconcile.execute();

    expect((await captures.findById(started.id))?.creditState).toBe(CreditState.UNSETTLED);
  });

  it('libera a reserva pendente de uma captura interrompida', async () => {
    const started = await start.execute(videoInput);
    credits.setUnavailable(true);
    await interrupt.execute('user-1', started.id);
    credits.setUnavailable(false);

    expect(await reconcile.execute()).toBe(1);

    const capture = await captures.findById(started.id);
    expect(capture?.status).toBe(CaptureStatus.INTERRUPTED);
    expect(capture?.creditState).toBe(CreditState.RELEASED);
  });

  it('ignora capturas sem pendência de crédito', async () => {
    await start.execute(videoInput);

    expect(await reconcile.execute()).toBe(0);
  });
});
