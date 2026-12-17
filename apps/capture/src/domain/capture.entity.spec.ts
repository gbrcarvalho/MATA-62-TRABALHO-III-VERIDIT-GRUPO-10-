import { describe, expect, it } from 'vitest';
import { Capture, type CreateCaptureInput } from './capture.entity.js';
import { CaptureStatus, CaptureType, CreditState } from './enums.js';
import { InvalidCaptureTransition } from './errors.js';

const input: CreateCaptureInput = {
  id: 'capture-1',
  userId: 'user-1',
  userEmail: 'user@example.com',
  userName: 'Usuário',
  title: 'Publicação',
  url: 'https://exemplo.com',
  type: CaptureType.SCREENSHOT,
  startedAt: new Date('2026-12-08T12:00:00.000Z'),
};

const manifest = {
  captureId: 'capture-1',
  userId: 'user-1',
  sealedAt: '2026-12-08T12:00:02.000Z',
  algorithm: 'HMAC-SHA256' as const,
  artifacts: [],
  signature: 'a'.repeat(64),
};

const artifact = {
  name: 'capture.png',
  mimeType: 'image/png',
  size: 10,
  sha256: 'b'.repeat(64),
  sealedAt: '2026-12-08T12:00:02.000Z',
};

function newCapture(): Capture {
  const capture = Capture.create(input);
  capture.reserve('reservation-1');
  return capture;
}

describe('Capture: estado da captura', () => {
  it('nasce em RESERVED sem crédito e com evento inicial', () => {
    const capture = Capture.create(input);

    expect(capture.status).toBe(CaptureStatus.RESERVED);
    expect(capture.creditState).toBe(CreditState.NONE);
    expect(capture.events).toHaveLength(1);
    expect(capture.events[0].type).toBe('STATUS_CHANGED');
  });

  it('percorre o fluxo de screenshot até COMPLETED', () => {
    const capture = newCapture();

    capture.markCapturing();
    capture.markSealing();
    capture.markCompleted(new Date('2026-12-08T12:00:02.000Z'));

    expect(capture.status).toBe(CaptureStatus.COMPLETED);
    expect(capture.finishedAt?.toISOString()).toBe('2026-12-08T12:00:02.000Z');
    expect(capture.isTerminal()).toBe(true);
  });

  it('rejeita pular etapas', () => {
    const capture = newCapture();

    expect(() => capture.markSealing()).toThrow(InvalidCaptureTransition);
    expect(() => capture.markCompleted()).toThrow(InvalidCaptureTransition);
  });

  it('não sai de COMPLETED', () => {
    const capture = newCapture();
    capture.markCapturing();
    capture.markSealing();
    capture.markCompleted();

    expect(() => capture.markInterrupted('falha')).toThrow(InvalidCaptureTransition);
    expect(() => capture.markCapturing()).toThrow(InvalidCaptureTransition);
  });

  it('interromper é idempotente', () => {
    const capture = newCapture();

    capture.markInterrupted('timeout');
    const eventCount = capture.events.length;
    capture.markInterrupted('timeout');

    expect(capture.status).toBe(CaptureStatus.INTERRUPTED);
    expect(capture.failureReason).toBe('timeout');
    expect(capture.events.length).toBe(eventCount);
  });

  it('interrompe a partir de CAPTURING e SEALING', () => {
    const capturing = newCapture();
    capturing.markCapturing();
    capturing.markInterrupted('motor');
    expect(capturing.status).toBe(CaptureStatus.INTERRUPTED);

    const sealing = newCapture();
    sealing.markCapturing();
    sealing.markSealing();
    sealing.markInterrupted('selagem');
    expect(sealing.status).toBe(CaptureStatus.INTERRUPTED);
  });

  it('registra cada mudança de status na trilha de eventos', () => {
    const capture = newCapture();
    capture.markCapturing();

    const statusEvents = capture.events.filter((event) => event.type === 'STATUS_CHANGED');
    expect(statusEvents.map((event) => event.to)).toEqual([
      CaptureStatus.RESERVED,
      CaptureStatus.CAPTURING,
    ]);
    expect(statusEvents[1]).toMatchObject({
      from: CaptureStatus.RESERVED,
      to: CaptureStatus.CAPTURING,
    });
  });
});

describe('Capture: estado do crédito', () => {
  it('reserva e confirma o débito', () => {
    const capture = newCapture();

    expect(capture.creditState).toBe(CreditState.RESERVED);
    expect(capture.reservationId).toBe('reservation-1');

    capture.markCreditCommitted();
    expect(capture.creditState).toBe(CreditState.COMMITTED);
  });

  it('permite débito pendente e depois confirmado', () => {
    const capture = newCapture();

    capture.markCommitPending('Créditos indisponível');
    expect(capture.creditState).toBe(CreditState.COMMIT_PENDING);

    capture.markCreditCommitted();
    expect(capture.creditState).toBe(CreditState.COMMITTED);
  });

  it('libera a reserva, com liberação pendente possível', () => {
    const capture = newCapture();

    capture.markReleasePending('timeout');
    expect(capture.creditState).toBe(CreditState.RELEASE_PENDING);

    capture.markCreditReleased();
    expect(capture.creditState).toBe(CreditState.RELEASED);
  });

  it('marca reserva expirada como UNSETTLED e não sai dali', () => {
    const capture = newCapture();

    capture.markCommitPending('timeout');
    capture.markCreditUnsettled('reserva expirada');
    expect(capture.creditState).toBe(CreditState.UNSETTLED);

    expect(() => capture.markCreditCommitted()).toThrow(InvalidCaptureTransition);
  });

  it('não reserva duas vezes', () => {
    const capture = newCapture();

    expect(() => capture.reserve('reservation-2')).toThrow(InvalidCaptureTransition);
  });

  it('não confirma débito de reserva já liberada', () => {
    const capture = newCapture();
    capture.markCreditReleased();

    expect(() => capture.markCreditCommitted()).toThrow(InvalidCaptureTransition);
  });
});

describe('Capture: artefato e registro', () => {
  it('adiciona artefatos intermediários sem repetir nome', () => {
    const capture = newCapture();
    capture.markCapturing();

    capture.addArtifact(artifact);

    expect(capture.artifacts).toEqual([artifact]);
    expect(capture.hasArtifacts).toBe(true);
    expect(capture.events.some((event) => event.type === 'ARTIFACT_ADDED')).toBe(true);
    expect(() => capture.addArtifact(artifact)).toThrow();
  });

  it('guarda os artefatos e o manifesto selados', () => {
    const capture = newCapture();
    capture.markCapturing();
    capture.markSealing();

    capture.sealAll({
      ...manifest,
      artifacts: [artifact],
    });

    expect(capture.artifacts).toEqual([artifact]);
    expect(capture.manifest?.artifacts).toEqual([artifact]);
    expect(capture.events.some((event) => event.type === 'ARTIFACT_SEALED')).toBe(true);
  });

  it('marca o início e o fim da gravação em ms', () => {
    const capture = newCapture();
    capture.markCapturing();

    capture.markRecordingStarted(1000);
    capture.markRecordingStopped(3500);

    expect(capture.videoMarkers).toEqual({ startMs: 1000, endMs: 3500 });
  });

  it('marca registro pendente e depois sincronizado', () => {
    const capture = newCapture();

    expect(capture.recordSynced).toBe(false);

    capture.markRecordSyncFailed('arquivo bloqueado');
    expect(capture.recordSynced).toBe(false);

    capture.markRecordSynced();
    expect(capture.recordSynced).toBe(true);
  });
});

describe('Capture: snapshot', () => {
  it('reconstrói a captura a partir do snapshot', () => {
    const capture = newCapture();
    capture.markCapturing();
    capture.markSealing();
    capture.sealAll({ ...manifest, artifacts: [artifact] });
    capture.markCompleted(new Date('2026-12-08T12:00:02.000Z'));
    capture.markCommitPending('offline');

    const restored = Capture.fromSnapshot(JSON.parse(JSON.stringify(capture.toSnapshot())));

    expect(restored.toSnapshot()).toEqual(capture.toSnapshot());
    expect(restored.status).toBe(CaptureStatus.COMPLETED);
    expect(restored.creditState).toBe(CreditState.COMMIT_PENDING);
  });

  it('não expõe listas internas para alteração externa', () => {
    const capture = newCapture();

    capture.events.push({ at: 'x', type: 'ERROR' });

    expect(capture.events.some((event) => event.at === 'x')).toBe(false);
  });
});
