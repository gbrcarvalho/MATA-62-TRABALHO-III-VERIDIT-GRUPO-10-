import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { ValidationPipe, type INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { AppModule } from '../src/app.module.js';
import { OpenCaptureSessionService } from '../src/application/open-capture-session.service.js';
import { ReconcileCreditsService } from '../src/application/reconcile-credits.service.js';
import { CreditsGateway } from '../src/domain/ports/credits.gateway.js';
import { RecordStore } from '../src/domain/ports/record-store.js';
import { InMemoryCreditsGateway } from '../src/infra/gateways/in-memory-credits.gateway.js';
import { InMemoryRecordStore } from '../src/infra/records/in-memory-record-store.js';

const USER = 'user-1';
const SECRET = 'test-integrity-secret-with-at-least-32-chars';

function headers() {
  return { 'X-User-Id': USER, 'X-User-Email': 'user@example.com', 'X-User-Name': 'Usuário' };
}

describe('reconciliação de créditos (e2e) — ADR-011 / desvio de débito pendente', () => {
  let app: INestApplication;
  let directory: string;
  let credits: InMemoryCreditsGateway;
  let reconcile: ReconcileCreditsService;

  beforeAll(async () => {
    directory = await mkdtemp(join(tmpdir(), 'capture-reconcile-e2e-'));
    process.env.CAPTURE_DB_PATH = join(directory, 'captures.json');
    process.env.CAPTURE_STORAGE_DIR = join(directory, 'storage');
    process.env.INTEGRITY_SIGNING_SECRET = SECRET;

    credits = new InMemoryCreditsGateway();

    const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(CreditsGateway)
      .useValue(credits)
      .overrideProvider(RecordStore)
      .useValue(new InMemoryRecordStore())
      .compile();

    app = moduleRef.createNestApplication();
    app.useGlobalPipes(
      new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true }),
    );
    await app.init();

    reconcile = app.get(ReconcileCreditsService);
  });

  afterAll(async () => {
    await app.close();
    await rm(directory, { recursive: true, force: true });
    delete process.env.CAPTURE_DB_PATH;
    delete process.env.CAPTURE_STORAGE_DIR;
    delete process.env.INTEGRITY_SIGNING_SECRET;
  });

  beforeEach(() => {
    credits.setUnavailable(false);
  });

  const server = () => app.getHttpServer();

  async function startVideo(): Promise<{ id: string; reservationId: string }> {
    const response = await request(server())
      .post('/captures')
      .set(headers())
      .send({ url: 'https://exemplo.com', title: 'Vídeo', type: 'VIDEO' })
      .expect(201);

    await app.get(OpenCaptureSessionService).execute(USER, response.body.id);

    const reservationId = Object.keys(credits.reservationStates).pop()!;
    return { id: response.body.id, reservationId };
  }

  it('confirma o débito pendente depois que o Créditos volta', async () => {
    const { id } = await startVideo();
    credits.setUnavailable(true);
    await request(server()).post(`/captures/${id}/complete`).set(headers()).expect(200);
    credits.setUnavailable(false);

    await reconcile.execute();

    const after = await request(server()).get(`/captures/${id}`).set(headers()).expect(200);
    expect(after.body).toMatchObject({ status: 'COMPLETED', creditState: 'COMMITTED' });
  });

  it('marca o débito como não liquidado quando a reserva expirou', async () => {
    const { id, reservationId } = await startVideo();
    credits.setUnavailable(true);
    await request(server()).post(`/captures/${id}/complete`).set(headers()).expect(200);
    credits.setUnavailable(false);
    credits.expire(reservationId);

    await reconcile.execute();

    const after = await request(server()).get(`/captures/${id}`).set(headers()).expect(200);
    expect(after.body).toMatchObject({ status: 'COMPLETED', creditState: 'UNSETTLED' });
  });

  it('libera a reserva pendente depois que o Créditos volta', async () => {
    const { id } = await startVideo();
    credits.setUnavailable(true);
    await request(server()).post(`/captures/${id}/interrupt`).set(headers()).expect(200);
    credits.setUnavailable(false);

    await reconcile.execute();

    const after = await request(server()).get(`/captures/${id}`).set(headers()).expect(200);
    expect(after.body).toMatchObject({ status: 'INTERRUPTED', creditState: 'RELEASED' });
  });
});
