import { HmacManifestSigner, Sha256ArtifactHasher } from '@veridit/integrity';
import { InMemoryEmailQueuePublisher } from '@veridit/messaging';
import { beforeEach, describe, expect, it } from 'vitest';
import { Capture } from '../domain/capture.entity.js';
import { CaptureStatus, CaptureType, CreditState } from '../domain/enums.js';
import { FakeCaptureEngine, FakeRemoteBrowserSession } from '../infra/engine/fake-capture.engine.js';
import { InMemoryArtifactStorage } from '../infra/storage/in-memory-artifact-storage.js';
import { InMemoryCaptureRepository } from '../infra/repositories/in-memory-capture.repository.js';
import { InMemoryCreditsGateway } from '../infra/gateways/in-memory-credits.gateway.js';
import { InMemoryRecordStore } from '../infra/records/in-memory-record-store.js';
import { FixedTimestampProvider } from '../../test/support/fixtures.js';
import { CompleteCaptureService } from './complete-capture.service.js';
import {
  ExpireStaleCapturesService,
  TIMEOUT_INTERRUPTION_REASON,
} from './expire-stale-captures.service.js';
import { InterruptCaptureService } from './interrupt-capture.service.js';

const NOW = new Date('2026-12-08T12:00:00.000Z');
const SECRET = 'test-integrity-secret-with-at-least-32-chars';

async function capturingAt(
  id: string,
  sessionStartedAt: Date,
  credits: InMemoryCreditsGateway,
): Promise<Capture> {
  const capture = Capture.create({
    id,
    userId: 'user-1',
    userEmail: 'user@example.com',
    userName: 'Usuário',
    title: 'Teste',
    url: 'https://exemplo.com',
    type: CaptureType.VIDEO,
    startedAt: sessionStartedAt,
  });
  capture.reserve(await credits.reserve('user-1'));
  capture.markCapturing(sessionStartedAt);
  return capture;
}

describe('ExpireStaleCapturesService', () => {
  let captures: InMemoryCaptureRepository;
  let credits: InMemoryCreditsGateway;
  let engine: FakeCaptureEngine;
  let interrupt: InterruptCaptureService;
  let service: ExpireStaleCapturesService;

  beforeEach(() => {
    captures = new InMemoryCaptureRepository();
    credits = new InMemoryCreditsGateway();
    engine = new FakeCaptureEngine();
    const records = new InMemoryRecordStore();
    interrupt = new InterruptCaptureService(captures, engine, credits, records);
    const complete = new CompleteCaptureService(
      captures,
      engine,
      new InMemoryArtifactStorage(),
      credits,
      records,
      new InMemoryEmailQueuePublisher({ warn: () => {} }),
      new HmacManifestSigner(SECRET),
      new Sha256ArtifactHasher(),
      new FixedTimestampProvider(NOW),
      interrupt,
    );
    service = new ExpireStaleCapturesService(
      captures,
      complete,
      interrupt,
      new FixedTimestampProvider(NOW),
    );
  });

  it('interrompe captura reservada acima do tempo máximo e libera a reserva', async () => {
    const stale = Capture.create({
      id: 'old',
      userId: 'user-1',
      userEmail: 'user@example.com',
      userName: 'Usuário',
      title: 'Teste',
      url: 'https://exemplo.com',
      type: CaptureType.VIDEO,
      startedAt: new Date('2026-12-08T11:00:00.000Z'),
    });
    stale.reserve(await credits.reserve('user-1'));
    await captures.save(stale);

    const expired = await service.execute(10);

    expect(expired).toBe(1);
    const after = await captures.findById('old');
    expect(after?.status).toBe(CaptureStatus.INTERRUPTED);
    expect(after?.failureReason).toBe(TIMEOUT_INTERRUPTION_REASON);
    expect(after?.creditState).toBe(CreditState.RELEASED);
  });

  it('conclui automaticamente sessão expirada com artefatos e confirma o débito', async () => {
    const stale = await capturingAt('old', new Date('2026-12-08T11:00:00.000Z'), credits);
    await captures.save(stale);
    await engine.openSession('old', stale.url);

    const expired = await service.execute(10);

    expect(expired).toBe(1);
    const after = await captures.findById('old');
    expect(after?.status).toBe(CaptureStatus.COMPLETED);
    expect(after?.creditState).toBe(CreditState.COMMITTED);
    expect(after?.artifacts.length).toBeGreaterThan(0);
    expect(engine.getSession('old')).toBeUndefined();
  });

  it('interrompe sessão expirada sem artefatos e libera a reserva', async () => {
    const stale = await capturingAt('old', new Date('2026-12-08T11:00:00.000Z'), credits);
    await captures.save(stale);
    const session = (await engine.openSession('old', stale.url)) as FakeRemoteBrowserSession;
    await session.abort();

    await service.execute(10);

    const after = await captures.findById('old');
    expect(after?.status).toBe(CaptureStatus.INTERRUPTED);
    expect(after?.creditState).toBe(CreditState.RELEASED);
  });

  it('mantém sessões dentro do tempo máximo', async () => {
    const fresh = await capturingAt('fresh', new Date('2026-12-08T11:55:00.000Z'), credits);
    await captures.save(fresh);

    expect(await service.execute(10)).toBe(0);
    expect((await captures.findById('fresh'))?.status).toBe(CaptureStatus.CAPTURING);
  });

  it('não altera capturas já concluídas ou interrompidas', async () => {
    const completed = Capture.create({
      id: 'done',
      userId: 'user-1',
      userEmail: 'user@example.com',
      userName: 'Usuário',
      title: 'Feita',
      url: 'https://exemplo.com',
      type: CaptureType.SCREENSHOT,
      startedAt: new Date('2026-12-08T10:00:00.000Z'),
    });
    completed.reserve(await credits.reserve('user-1'));
    completed.markCapturing();
    completed.markSealing();
    completed.markCompleted(new Date('2026-12-08T10:01:00.000Z'));
    await captures.save(completed);

    expect(await service.execute(10)).toBe(0);
    expect((await captures.findById('done'))?.status).toBe(CaptureStatus.COMPLETED);
  });
});
