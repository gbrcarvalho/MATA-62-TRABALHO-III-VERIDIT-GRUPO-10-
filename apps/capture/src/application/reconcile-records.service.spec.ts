import { beforeEach, describe, expect, it } from 'vitest';
import { Capture } from '../domain/capture.entity.js';
import { CaptureType } from '../domain/enums.js';
import { RECORD_STATUS } from '../domain/ports/record-store.js';
import { InMemoryCaptureRepository } from '../infra/repositories/in-memory-capture.repository.js';
import { InMemoryRecordStore } from '../infra/records/in-memory-record-store.js';
import { ReconcileRecordsService } from './reconcile-records.service.js';

function interruptedCapture(id: string): Capture {
  const capture = Capture.create({
    id,
    userId: 'user-1',
    userEmail: 'user@example.com',
    userName: 'Usuário',
    title: 'Teste',
    url: 'https://exemplo.com',
    type: CaptureType.SCREENSHOT,
  });
  capture.reserve('reservation-1');
  capture.markCapturing();
  capture.markInterrupted('falha');
  capture.markRecordSyncFailed('arquivo bloqueado');
  return capture;
}

describe('ReconcileRecordsService', () => {
  let captures: InMemoryCaptureRepository;
  let records: InMemoryRecordStore;
  let reconcile: ReconcileRecordsService;

  beforeEach(() => {
    captures = new InMemoryCaptureRepository();
    records = new InMemoryRecordStore();
    reconcile = new ReconcileRecordsService(captures, records);
  });

  it('recria o registro falho de uma captura interrompida com registro pendente', async () => {
    await captures.save(interruptedCapture('capture-1'));

    expect(await reconcile.execute()).toBe(1);

    expect(await records.findById('capture-1')).toMatchObject({
      status: RECORD_STATUS.FAILED,
    });
    expect((await captures.findById('capture-1'))?.recordSynced).toBe(true);
  });

  it('mantém a pendência quando o Registros continua indisponível', async () => {
    await captures.save(interruptedCapture('capture-1'));
    records.setUnavailable(true);

    expect(await reconcile.execute()).toBe(0);
    expect((await captures.findById('capture-1'))?.recordSynced).toBe(false);
  });

  it('ignora capturas com registro já sincronizado', async () => {
    const capture = interruptedCapture('capture-1');
    capture.markRecordSynced();
    await captures.save(capture);

    expect(await reconcile.execute()).toBe(0);
  });
});
