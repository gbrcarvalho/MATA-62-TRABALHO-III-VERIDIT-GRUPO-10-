import { HmacManifestSigner, Sha256ArtifactHasher, verifyManifest } from '@veridit/integrity';
import { InMemoryEmailQueuePublisher } from '@veridit/messaging';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { CaptureStatus, CaptureType, CreditState } from '../domain/enums.js';
import {
  CaptureEngineError,
  CaptureNotFound,
  CreditsUnavailable,
  InsufficientCredits,
  InvalidCaptureRequest,
  InvalidCaptureTransition,
  InvalidCaptureUrl,
  RecordsUnavailable,
} from '../domain/errors.js';
import { RECORD_STATUS } from '../domain/ports/record-store.js';
import { FakeCaptureEngine } from '../infra/engine/fake-capture.engine.js';
import { InMemoryArtifactStorage } from '../infra/storage/in-memory-artifact-storage.js';
import { InMemoryCaptureRepository } from '../infra/repositories/in-memory-capture.repository.js';
import { InMemoryCreditsGateway } from '../infra/gateways/in-memory-credits.gateway.js';
import { InMemoryRecordStore } from '../infra/records/in-memory-record-store.js';
import { CompleteCaptureService } from './complete-capture.service.js';
import { GetCaptureService } from './get-capture.service.js';
import { InterruptCaptureService } from './interrupt-capture.service.js';
import { StartCaptureService, type StartCaptureInput } from './start-capture.service.js';
import { FixedTimestampProvider, SequenceIdGenerator } from '../../test/support/fixtures.js';

const SECRET = 'test-integrity-secret-with-at-least-32-chars';
const USER = 'user-1';
const OTHER_USER = 'user-2';
const silentLogger = { warn: () => {} };

function input(overrides: Partial<StartCaptureInput> = {}): StartCaptureInput {
  return {
    userId: USER,
    userEmail: 'user@example.com',
    userName: 'Usuário',
    url: 'https://exemplo.com',
    title: 'Publicação',
    type: CaptureType.SCREENSHOT,
    ...overrides,
  };
}

describe('serviços de captura', () => {
  let captures: InMemoryCaptureRepository;
  let engine: FakeCaptureEngine;
  let storage: InMemoryArtifactStorage;
  let credits: InMemoryCreditsGateway;
  let records: InMemoryRecordStore;
  let email: InMemoryEmailQueuePublisher;
  let signer: HmacManifestSigner;
  let start: StartCaptureService;
  let complete: CompleteCaptureService;
  let interrupt: InterruptCaptureService;
  let get: GetCaptureService;

  beforeEach(() => {
    captures = new InMemoryCaptureRepository();
    engine = new FakeCaptureEngine();
    storage = new InMemoryArtifactStorage();
    credits = new InMemoryCreditsGateway();
    records = new InMemoryRecordStore();
    signer = new HmacManifestSigner(SECRET);
    const hasher = new Sha256ArtifactHasher();
    const timestamps = new FixedTimestampProvider();

    email = new InMemoryEmailQueuePublisher(silentLogger);
    interrupt = new InterruptCaptureService(captures, engine, credits, records);
    complete = new CompleteCaptureService(
      captures,
      engine,
      storage,
      credits,
      records,
      email,
      signer,
      hasher,
      timestamps,
      interrupt,
    );
    start = new StartCaptureService(
      { allowPrivateUrls: false },
      new SequenceIdGenerator(),
      captures,
      credits,
      records,
      engine,
      complete,
      interrupt,
    );
    get = new GetCaptureService(captures);
  });

  describe('início (REQ-08 / REQ-11a)', () => {
    it('conclui uma captura de tela, sela o artefato e confirma o débito', async () => {
      const capture = await start.execute(input());

      expect(capture.status).toBe(CaptureStatus.COMPLETED);
      expect(capture.creditState).toBe(CreditState.COMMITTED);
      expect(capture.artifacts.map((artifact) => artifact.name)).toEqual(['capture.png']);
      expect(capture.manifest).toBeDefined();
      expect(verifyManifest(capture.manifest!, signer)).toBe(true);
      expect(await storage.read(capture.id, 'capture.png')).toEqual(expect.any(Buffer));
    });

    it('publica o e-mail de conclusão da captura de tela', async () => {
      const capture = await start.execute(input());

      expect(email.published).toHaveLength(1);
      expect(email.published[0]).toMatchObject({
        email: 'user@example.com',
        subject: 'Captura de tela concluída — Publicação',
      });
      expect(capture.events.some((event) => event.type === 'EMAIL_QUEUED')).toBe(true);
    });

    it('mantém a captura concluída quando o e-mail não é enfileirado', async () => {
      vi.spyOn(email, 'publish').mockRejectedValueOnce(new Error('broker indisponível'));

      const capture = await start.execute(input());

      expect(capture.status).toBe(CaptureStatus.COMPLETED);
      expect(capture.creditState).toBe(CreditState.COMMITTED);
      expect(capture.events.some((event) => event.type === 'ERROR')).toBe(true);
    });

    it('grava o registro como concluído ao final da captura de tela', async () => {
      const capture = await start.execute(input());
      const record = await records.findById(capture.id);

      expect(record).toMatchObject({
        recordId: capture.id,
        userId: USER,
        status: RECORD_STATUS.COMPLETED,
        dataType: ['IMAGE'],
        nOfImages: 1,
        nOfVideos: 0,
      });
      expect(record?.finishedAt).toBe('2026-12-08T12:00:00.000Z');
    });

    it('inicia uma gravação em CAPTURING sem confirmar o débito', async () => {
      const capture = await start.execute(input({ type: CaptureType.VIDEO }));

      expect(capture.status).toBe(CaptureStatus.CAPTURING);
      expect(capture.creditState).toBe(CreditState.RESERVED);
      expect(capture.artifacts).toHaveLength(0);
      expect(credits.availableBalance).toBe(9);

      const record = await records.findById(capture.id);
      expect(record).toMatchObject({ status: RECORD_STATUS.IN_PROGRESS, finishedAt: '' });
    });

    it('não persiste nada quando o saldo é insuficiente', async () => {
      credits.setBalance(0);

      await expect(start.execute(input())).rejects.toThrow(InsufficientCredits);
      expect(await captures.findAll()).toHaveLength(0);
      expect(await records.findById('capture-1')).toBeNull();
    });

    it('não persiste nada quando o Créditos está indisponível', async () => {
      credits.setUnavailable(true);

      await expect(start.execute(input())).rejects.toThrow(CreditsUnavailable);
      expect(await captures.findAll()).toHaveLength(0);
    });

    it('rejeita URL inválida antes de reservar crédito', async () => {
      await expect(start.execute(input({ url: 'http://localhost:3000' }))).rejects.toThrow(
        InvalidCaptureUrl,
      );
      expect(credits.availableBalance).toBe(10);
    });

    it('rejeita título vazio ou acima de 200 caracteres', async () => {
      await expect(start.execute(input({ title: '   ' }))).rejects.toThrow(InvalidCaptureRequest);
      await expect(start.execute(input({ title: 'a'.repeat(201) }))).rejects.toThrow(
        InvalidCaptureRequest,
      );
    });

    it('interrompe e libera a reserva quando o registro não pode ser gravado', async () => {
      records.setUnavailable(true);

      await expect(start.execute(input())).rejects.toThrow(RecordsUnavailable);

      const [capture] = await captures.findAll();
      expect(capture.status).toBe(CaptureStatus.INTERRUPTED);
      expect(capture.creditState).toBe(CreditState.RELEASED);
      expect(credits.availableBalance).toBe(10);
    });

    it('responde interrompida e libera a reserva quando o motor de tela falha', async () => {
      engine.failOn = 'screenshot';

      const capture = await start.execute(input());

      expect(capture.status).toBe(CaptureStatus.INTERRUPTED);
      expect(capture.creditState).toBe(CreditState.RELEASED);
      expect(capture.failureReason).toContain('screenshot');
      expect(credits.availableBalance).toBe(10);
    });

    it('responde interrompida quando a gravação não pode começar', async () => {
      engine.failOn = 'video-start';

      const capture = await start.execute(input({ type: CaptureType.VIDEO }));

      expect(capture.status).toBe(CaptureStatus.INTERRUPTED);
      expect(capture.creditState).toBe(CreditState.RELEASED);
    });
  });

  describe('conclusão de gravação (REQ-09)', () => {
    it('conclui uma gravação e sela o artefato de vídeo', async () => {
      const started = await start.execute(input({ type: CaptureType.VIDEO }));

      const capture = await complete.execute(USER, started.id);

      expect(capture.status).toBe(CaptureStatus.COMPLETED);
      expect(capture.creditState).toBe(CreditState.COMMITTED);
      expect(capture.artifacts[0]).toMatchObject({ name: 'capture.mp4', mimeType: 'video/mp4' });
      expect(verifyManifest(capture.manifest!, signer)).toBe(true);
    });

    it('publica o e-mail de conclusão da gravação', async () => {
      const started = await start.execute(input({ type: CaptureType.VIDEO }));

      await complete.execute(USER, started.id);

      expect(email.published).toHaveLength(1);
      expect(email.published[0].subject).toBe('Gravação concluída — Publicação');
    });

    it('é idempotente quando a captura já está concluída', async () => {
      const started = await start.execute(input({ type: CaptureType.VIDEO }));
      await complete.execute(USER, started.id);

      const again = await complete.execute(USER, started.id);

      expect(again.status).toBe(CaptureStatus.COMPLETED);
      expect(again.creditState).toBe(CreditState.COMMITTED);
      expect(again.artifacts).toHaveLength(1);
    });

    it('recusa concluir captura interrompida', async () => {
      const started = await start.execute(input({ type: CaptureType.VIDEO }));
      await interrupt.execute(USER, started.id);

      await expect(complete.execute(USER, started.id)).rejects.toThrow(InvalidCaptureTransition);
    });

    it('não revela captura de outro usuário', async () => {
      const started = await start.execute(input({ type: CaptureType.VIDEO }));

      await expect(complete.execute(OTHER_USER, started.id)).rejects.toThrow(CaptureNotFound);
    });

    it('conclui com débito pendente quando o commit falha', async () => {
      const started = await start.execute(input({ type: CaptureType.VIDEO }));
      credits.setUnavailable(true);

      const capture = await complete.execute(USER, started.id);

      expect(capture.status).toBe(CaptureStatus.COMPLETED);
      expect(capture.creditState).toBe(CreditState.COMMIT_PENDING);
      expect(capture.artifacts).toHaveLength(1);
    });

    it('marca débito como não liquidado quando a reserva expirou', async () => {
      const started = await start.execute(input({ type: CaptureType.VIDEO }));
      credits.expire(started.reservationId!);

      const capture = await complete.execute(USER, started.id);

      expect(capture.status).toBe(CaptureStatus.COMPLETED);
      expect(capture.creditState).toBe(CreditState.UNSETTLED);
    });

    it('mantém o artefato e permite repetir quando o registro falha na conclusão', async () => {
      const started = await start.execute(input({ type: CaptureType.VIDEO }));
      records.setUnavailable(true);

      await expect(complete.execute(USER, started.id)).rejects.toThrow(RecordsUnavailable);

      const sealing = await get.execute(USER, started.id);
      expect(sealing.status).toBe(CaptureStatus.SEALING);
      expect(sealing.manifest).toBeDefined();
      expect(sealing.recordSynced).toBe(false);

      records.setUnavailable(false);
      const capture = await complete.execute(USER, started.id);

      expect(capture.status).toBe(CaptureStatus.COMPLETED);
      expect(capture.creditState).toBe(CreditState.COMMITTED);
      expect(capture.artifacts).toHaveLength(1);
    });

    it('interrompe e libera a reserva quando o motor não encerra a gravação', async () => {
      const started = await start.execute(input({ type: CaptureType.VIDEO }));
      engine.failOn = 'video-stop';

      await expect(complete.execute(USER, started.id)).rejects.toThrow(CaptureEngineError);

      const capture = await get.execute(USER, started.id);
      expect(capture.status).toBe(CaptureStatus.INTERRUPTED);
      expect(capture.creditState).toBe(CreditState.RELEASED);
    });
  });

  describe('interrupção (REQ-09)', () => {
    it('interrompe uma gravação, aborta o motor e libera a reserva', async () => {
      const started = await start.execute(input({ type: CaptureType.VIDEO }));

      const capture = await interrupt.execute(USER, started.id);

      expect(capture.status).toBe(CaptureStatus.INTERRUPTED);
      expect(capture.creditState).toBe(CreditState.RELEASED);
      expect(credits.availableBalance).toBe(10);

      const record = await records.findById(started.id);
      expect(record?.status).toBe(RECORD_STATUS.FAILED);
    });

    it('é idempotente quando a captura já está interrompida', async () => {
      const started = await start.execute(input({ type: CaptureType.VIDEO }));
      await interrupt.execute(USER, started.id);

      const again = await interrupt.execute(USER, started.id);

      expect(again.status).toBe(CaptureStatus.INTERRUPTED);
      expect(again.creditState).toBe(CreditState.RELEASED);
    });

    it('recusa interromper captura concluída', async () => {
      const started = await start.execute(input());

      await expect(interrupt.execute(USER, started.id)).rejects.toThrow(InvalidCaptureTransition);
    });

    it('deixa a liberação pendente quando o Créditos está indisponível', async () => {
      const started = await start.execute(input({ type: CaptureType.VIDEO }));
      credits.setUnavailable(true);

      const capture = await interrupt.execute(USER, started.id);

      expect(capture.status).toBe(CaptureStatus.INTERRUPTED);
      expect(capture.creditState).toBe(CreditState.RELEASE_PENDING);
    });

    it('marca como não liquidada quando a reserva já não existe', async () => {
      const started = await start.execute(input({ type: CaptureType.VIDEO }));
      credits.expire(started.reservationId!);

      const capture = await interrupt.execute(USER, started.id);

      expect(capture.creditState).toBe(CreditState.UNSETTLED);
    });
  });

  describe('consulta', () => {
    it('retorna a captura do próprio usuário', async () => {
      const started = await start.execute(input());

      const found = await get.execute(USER, started.id);

      expect(found.id).toBe(started.id);
    });

    it('responde não encontrada para outro usuário', async () => {
      const started = await start.execute(input());

      await expect(get.execute(OTHER_USER, started.id)).rejects.toThrow(CaptureNotFound);
    });
  });
});
