import { HmacManifestSigner, Sha256ArtifactHasher, verifyManifest } from '@veridit/integrity';
import { InMemoryEmailQueuePublisher } from '@veridit/messaging';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { CaptureStatus, CaptureType, CreditState } from '../domain/enums.js';
import {
  CaptureEngineError,
  CaptureNotFound,
  CaptureSessionNotFound,
  CreditsUnavailable,
  EmptyCapture,
  InsufficientCredits,
  InvalidCaptureRequest,
  InvalidCaptureTransition,
  InvalidCaptureUrl,
  InvalidRecordingTransition,
  RecordsUnavailable,
} from '../domain/errors.js';
import { RECORD_STATUS } from '../domain/ports/record-store.js';
import { FakeCaptureEngine } from '../infra/engine/fake-capture.engine.js';
import { InMemoryArtifactStorage } from '../infra/storage/in-memory-artifact-storage.js';
import { InMemoryCaptureRepository } from '../infra/repositories/in-memory-capture.repository.js';
import { InMemoryCreditsGateway } from '../infra/gateways/in-memory-credits.gateway.js';
import { InMemoryRecordStore } from '../infra/records/in-memory-record-store.js';
import { CaptureScreenshotService } from './capture-screenshot.service.js';
import { CompleteCaptureService } from './complete-capture.service.js';
import { GetCaptureService } from './get-capture.service.js';
import { InterruptCaptureService } from './interrupt-capture.service.js';
import { OpenCaptureSessionService } from './open-capture-session.service.js';
import { StartCaptureService, type StartCaptureInput } from './start-capture.service.js';
import { StartRecordingService } from './start-recording.service.js';
import { StopRecordingService } from './stop-recording.service.js';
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
  let openSession: OpenCaptureSessionService;
  let screenshot: CaptureScreenshotService;
  let startRecording: StartRecordingService;
  let stopRecording: StopRecordingService;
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
      interrupt,
    );
    openSession = new OpenCaptureSessionService(captures, engine);
    screenshot = new CaptureScreenshotService(captures, engine, storage, hasher, timestamps);
    startRecording = new StartRecordingService(captures, engine);
    stopRecording = new StopRecordingService(captures, engine);
    get = new GetCaptureService(captures);
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  async function startAndOpen(overrides: Partial<StartCaptureInput> = {}) {
    const capture = await start.execute(input(overrides));
    await openSession.execute(USER, capture.id);

    return capture.id;
  }

  describe('início (REQ-08 / REQ-11a)', () => {
    it('cria a captura em RESERVED, reserva o crédito e grava o registro em andamento', async () => {
      const capture = await start.execute(input());

      expect(capture.status).toBe(CaptureStatus.RESERVED);
      expect(capture.creditState).toBe(CreditState.RESERVED);
      expect(capture.artifacts).toHaveLength(0);
      expect(capture.sessionStartedAt).toBeUndefined();
      expect(engine.getSession(capture.id)).toBeUndefined();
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
  });

  describe('sessão interativa (REQ-08)', () => {
    it('abre a sessão, muda para CAPTURING e registra o início da sessão', async () => {
      const created = await start.execute(input());
      const session = await openSession.execute(USER, created.id);
      const capture = await get.execute(USER, created.id);

      expect(session.captureId).toBe(created.id);
      expect(capture.status).toBe(CaptureStatus.CAPTURING);
      expect(capture.sessionStartedAt).toEqual(session.startedAt);
      expect(capture.creditState).toBe(CreditState.RESERVED);
    });

    it('reconecta à mesma sessão sem abrir outro navegador', async () => {
      const id = await startAndOpen();
      const first = engine.getSession(id);

      const again = await openSession.execute(USER, id);

      expect(again).toBe(first);
      expect(await captures.findAll()).toHaveLength(1);
    });

    it('não abre sessão para captura de outro usuário', async () => {
      const created = await start.execute(input());

      await expect(openSession.execute(OTHER_USER, created.id)).rejects.toThrow(CaptureNotFound);
    });

    it('interrompe a sessão aberta ao cancelar e libera a reserva', async () => {
      const id = await startAndOpen();
      const session = engine.getSession(id)!;

      const capture = await interrupt.execute(USER, id);

      expect(session).toBeDefined();
      expect(engine.getSession(id)).toBeUndefined();
      expect(capture.status).toBe(CaptureStatus.INTERRUPTED);
      expect(capture.creditState).toBe(CreditState.RELEASED);
      expect(credits.availableBalance).toBe(10);
    });

    it('exige sessão aberta para tirar print', async () => {
      const created = await start.execute(input());

      await expect(screenshot.execute(USER, created.id)).rejects.toThrow(
        InvalidCaptureTransition,
      );
    });

    it('exige sessão aberta para capturar print em estado CAPTURING sem sessão', async () => {
      const created = await start.execute(input());
      const capture = await captures.findById(created.id);
      capture!.markCapturing();
      await captures.save(capture!);

      await expect(screenshot.execute(USER, created.id)).rejects.toThrow(CaptureSessionNotFound);
    });
  });

  describe('prints e gravação (REQ-11a / REQ-09)', () => {
    it('adiciona prints numerados como artefatos', async () => {
      const id = await startAndOpen();

      const first = await screenshot.execute(USER, id);
      const second = await screenshot.execute(USER, id);

      expect(first).toMatchObject({ name: 'screenshot-001.png', mimeType: 'image/png' });
      expect(second).toMatchObject({ name: 'screenshot-002.png', mimeType: 'image/png' });
      expect((await storage.read(id, 'screenshot-001.png')).length).toBeGreaterThan(0);
    });

    it('marca início e fim da gravação em ms desde a abertura da sessão', async () => {
      vi.useFakeTimers();
      vi.setSystemTime(new Date('2026-12-08T12:00:00.000Z'));
      const id = await startAndOpen();

      vi.advanceTimersByTime(1500);
      await startRecording.execute(USER, id);
      vi.advanceTimersByTime(2000);
      const capture = await stopRecording.execute(USER, id);

      expect(capture.videoMarkers).toEqual({ startMs: 1500, endMs: 3500 });
    });

    it('é idempotente ao iniciar e parar a gravação', async () => {
      const id = await startAndOpen();

      await startRecording.execute(USER, id);
      const started = await startRecording.execute(USER, id);
      await stopRecording.execute(USER, id);
      const stopped = await stopRecording.execute(USER, id);

      expect(started.videoMarkers?.startMs).toBe(stopped.videoMarkers?.startMs);
      expect(stopped.videoMarkers?.endMs).toBeDefined();
    });

    it('recusa parar gravação não iniciada', async () => {
      const id = await startAndOpen();

      await expect(stopRecording.execute(USER, id)).rejects.toThrow(InvalidRecordingTransition);
    });

    it('recusa uma segunda gravação no mesmo registro', async () => {
      const id = await startAndOpen();
      await startRecording.execute(USER, id);
      await stopRecording.execute(USER, id);

      await expect(startRecording.execute(USER, id)).rejects.toThrow(InvalidRecordingTransition);
    });
  });

  describe('conclusão (REQ-09 / REQ-11a)', () => {
    it('sela prints e vídeo juntos no manifesto, com marcadores, e confirma o débito', async () => {
      vi.useFakeTimers();
      vi.setSystemTime(new Date('2026-12-08T12:00:00.000Z'));
      const id = await startAndOpen();
      await screenshot.execute(USER, id);
      vi.advanceTimersByTime(1000);
      await startRecording.execute(USER, id);
      await screenshot.execute(USER, id);
      vi.advanceTimersByTime(2500);
      await stopRecording.execute(USER, id);

      const capture = await complete.execute(USER, id);

      expect(capture.status).toBe(CaptureStatus.COMPLETED);
      expect(capture.creditState).toBe(CreditState.COMMITTED);
      expect(capture.artifacts.map((artifact) => artifact.name)).toEqual([
        'capture.webm',
        'screenshot-001.png',
        'screenshot-002.png',
      ]);
      expect(capture.manifest?.video).toEqual({ startMs: 1000, endMs: 3500 });
      expect(verifyManifest(capture.manifest!, signer)).toBe(true);
      expect(engine.getSession(id)).toBeUndefined();
      expect(credits.availableBalance).toBe(9);
      expect(email.published).toHaveLength(1);
      expect(email.published[0].subject).toBe('Captura de tela concluída — Publicação');
      expect(await storage.read(id, 'capture.webm')).toEqual(expect.any(Buffer));
    });

    it('conclui só com o vídeo da sessão, sem prints', async () => {
      const id = await startAndOpen();

      const capture = await complete.execute(USER, id);

      expect(capture.status).toBe(CaptureStatus.COMPLETED);
      expect(capture.artifacts.map((artifact) => artifact.name)).toEqual(['capture.webm']);
      expect(capture.manifest?.video).toBeUndefined();
      expect(verifyManifest(capture.manifest!, signer)).toBe(true);
    });

    it('deriva tipo e contagem do registro a partir dos artefatos selados', async () => {
      const id = await startAndOpen();
      await screenshot.execute(USER, id);
      const capture = await complete.execute(USER, id);

      const record = await records.findById(id);
      expect(record).toMatchObject({
        recordId: capture.id,
        status: RECORD_STATUS.COMPLETED,
        dataType: ['IMAGE', 'VIDEO'],
        nOfImages: 1,
        nOfVideos: 1,
      });
    });

    it('publica o e-mail de conclusão e mantém a captura se o e-mail falhar', async () => {
      vi.spyOn(email, 'publish').mockRejectedValueOnce(new Error('broker indisponível'));
      const id = await startAndOpen();

      const capture = await complete.execute(USER, id);

      expect(capture.status).toBe(CaptureStatus.COMPLETED);
      expect(capture.events.some((event) => event.type === 'ERROR')).toBe(true);
    });

    it('é idempotente quando a captura já está concluída', async () => {
      const id = await startAndOpen();
      await complete.execute(USER, id);

      const again = await complete.execute(USER, id);

      expect(again.status).toBe(CaptureStatus.COMPLETED);
      expect(again.creditState).toBe(CreditState.COMMITTED);
      expect(again.artifacts).toHaveLength(1);
    });

    it('interrompe e libera a reserva ao concluir sem nenhum artefato', async () => {
      const created = await start.execute(input());

      await expect(complete.execute(USER, created.id)).rejects.toThrow(EmptyCapture);

      const capture = await get.execute(USER, created.id);
      expect(capture.status).toBe(CaptureStatus.INTERRUPTED);
      expect(capture.creditState).toBe(CreditState.RELEASED);
      expect(credits.availableBalance).toBe(10);
    });

    it('recusa concluir captura interrompida', async () => {
      const id = await startAndOpen();
      await interrupt.execute(USER, id);

      await expect(complete.execute(USER, id)).rejects.toThrow(InvalidCaptureTransition);
    });

    it('não revela captura de outro usuário', async () => {
      const id = await startAndOpen();

      await expect(complete.execute(OTHER_USER, id)).rejects.toThrow(CaptureNotFound);
    });

    it('conclui com débito pendente quando o commit falha', async () => {
      const id = await startAndOpen();
      credits.setUnavailable(true);

      const capture = await complete.execute(USER, id);

      expect(capture.status).toBe(CaptureStatus.COMPLETED);
      expect(capture.creditState).toBe(CreditState.COMMIT_PENDING);
      expect(capture.artifacts).toHaveLength(1);
    });

    it('marca débito como não liquidado quando a reserva expirou', async () => {
      const id = await startAndOpen();
      const captureBefore = await get.execute(USER, id);
      credits.expire(captureBefore.reservationId!);

      const capture = await complete.execute(USER, id);

      expect(capture.status).toBe(CaptureStatus.COMPLETED);
      expect(capture.creditState).toBe(CreditState.UNSETTLED);
    });

    it('mantém os artefatos e permite repetir quando o registro falha na conclusão', async () => {
      const id = await startAndOpen();
      await screenshot.execute(USER, id);
      records.setUnavailable(true);

      await expect(complete.execute(USER, id)).rejects.toThrow(RecordsUnavailable);

      const sealing = await get.execute(USER, id);
      expect(sealing.status).toBe(CaptureStatus.SEALING);
      expect(sealing.manifest).toBeDefined();
      expect(sealing.recordSynced).toBe(false);

      records.setUnavailable(false);
      const capture = await complete.execute(USER, id);

      expect(capture.status).toBe(CaptureStatus.COMPLETED);
      expect(capture.creditState).toBe(CreditState.COMMITTED);
      expect(capture.artifacts).toHaveLength(2);
    });

    it('interrompe e libera a reserva quando o motor não encerra a sessão', async () => {
      const id = await startAndOpen();
      engine.failOn = 'close';

      await expect(complete.execute(USER, id)).rejects.toThrow(CaptureEngineError);

      const capture = await get.execute(USER, id);
      expect(capture.status).toBe(CaptureStatus.INTERRUPTED);
      expect(capture.creditState).toBe(CreditState.RELEASED);
    });
  });

  describe('interrupção (REQ-09)', () => {
    it('é idempotente quando a captura já está interrompida', async () => {
      const id = await startAndOpen();
      await interrupt.execute(USER, id);

      const again = await interrupt.execute(USER, id);

      expect(again.status).toBe(CaptureStatus.INTERRUPTED);
      expect(again.creditState).toBe(CreditState.RELEASED);
    });

    it('recusa interromper captura concluída', async () => {
      const id = await startAndOpen();
      await complete.execute(USER, id);

      await expect(interrupt.execute(USER, id)).rejects.toThrow(InvalidCaptureTransition);
    });

    it('deixa a liberação pendente quando o Créditos está indisponível', async () => {
      const id = await startAndOpen();
      credits.setUnavailable(true);

      const capture = await interrupt.execute(USER, id);

      expect(capture.status).toBe(CaptureStatus.INTERRUPTED);
      expect(capture.creditState).toBe(CreditState.RELEASE_PENDING);
    });

    it('marca como não liquidada quando a reserva já não existe', async () => {
      const id = await startAndOpen();
      const captureBefore = await get.execute(USER, id);
      credits.expire(captureBefore.reservationId!);

      const capture = await interrupt.execute(USER, id);

      expect(capture.creditState).toBe(CreditState.UNSETTLED);
    });
  });

  describe('consulta', () => {
    it('retorna a captura do próprio usuário', async () => {
      const created = await start.execute(input());

      const found = await get.execute(USER, created.id);

      expect(found.id).toBe(created.id);
    });

    it('responde não encontrada para outro usuário', async () => {
      const created = await start.execute(input());

      await expect(get.execute(OTHER_USER, created.id)).rejects.toThrow(CaptureNotFound);
    });
  });
});
