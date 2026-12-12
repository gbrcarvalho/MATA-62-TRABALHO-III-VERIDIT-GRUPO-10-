import { beforeEach, describe, expect, it } from 'vitest';
import { Capture } from '../domain/capture.entity.js';
import { CaptureStatus, CaptureType, CreditState } from '../domain/enums.js';
import { FakeCaptureEngine } from '../infra/engine/fake-capture.engine.js';
import { InMemoryCaptureRepository } from '../infra/repositories/in-memory-capture.repository.js';
import { InMemoryCreditsGateway } from '../infra/gateways/in-memory-credits.gateway.js';
import { InMemoryRecordStore } from '../infra/records/in-memory-record-store.js';
import { FixedTimestampProvider } from '../../test/support/fixtures.js';
import {
  ExpireStaleCapturesService,
  TIMEOUT_INTERRUPTION_REASON,
} from './expire-stale-captures.service.js';
import { InterruptCaptureService } from './interrupt-capture.service.js';

const NOW = new Date('2026-12-08T12:00:00.000Z');

async function reservedCapture(
  id: string,
  startedAt: Date,
  credits: InMemoryCreditsGateway,
  type = CaptureType.VIDEO,
): Promise<Capture> {
  const capture = Capture.create({
    id,
    userId: 'user-1',
    userEmail: 'user@example.com',
    userName: 'Usuário',
    title: 'Teste',
    url: 'https://exemplo.com',
    type,
    startedAt,
  });
  capture.reserve(await credits.reserve('user-1'));
  capture.markCapturing();
  return capture;
}

describe('ExpireStaleCapturesService', () => {
  let captures: InMemoryCaptureRepository;
  let credits: InMemoryCreditsGateway;
  let service: ExpireStaleCapturesService;

  beforeEach(() => {
    captures = new InMemoryCaptureRepository();
    credits = new InMemoryCreditsGateway();
    const interrupt = new InterruptCaptureService(
      captures,
      new FakeCaptureEngine(),
      credits,
      new InMemoryRecordStore(),
    );
    service = new ExpireStaleCapturesService(captures, interrupt, new FixedTimestampProvider(NOW));
  });

  it('interrompe capturas em andamento acima do tempo máximo e libera a reserva', async () => {
    const stale = await reservedCapture('old', new Date('2026-12-08T11:00:00.000Z'), credits);
    await captures.save(stale);

    const interrupted = await service.execute(10);

    expect(interrupted).toBe(1);
    const after = await captures.findById('old');
    expect(after?.status).toBe(CaptureStatus.INTERRUPTED);
    expect(after?.failureReason).toBe(TIMEOUT_INTERRUPTION_REASON);
    expect(after?.creditState).toBe(CreditState.RELEASED);
  });

  it('mantém capturas dentro do tempo máximo', async () => {
    const fresh = await reservedCapture('fresh', new Date('2026-12-08T11:55:00.000Z'), credits);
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
