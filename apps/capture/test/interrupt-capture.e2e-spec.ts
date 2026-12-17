import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { ValidationPipe, type INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { AppModule } from '../src/app.module.js';
import { OpenCaptureSessionService } from '../src/application/open-capture-session.service.js';
import { CreditsGateway } from '../src/domain/ports/credits.gateway.js';
import { RecordStore } from '../src/domain/ports/record-store.js';
import { InMemoryCreditsGateway } from '../src/infra/gateways/in-memory-credits.gateway.js';
import { InMemoryRecordStore } from '../src/infra/records/in-memory-record-store.js';

const USER = 'user-1';
const OTHER = 'user-2';
const EMAIL = 'user@example.com';
const NAME = 'Usuário';
const SECRET = 'test-integrity-secret-with-at-least-32-chars';

function headers(userId = USER) {
  return { 'X-User-Id': userId, 'X-User-Email': EMAIL, 'X-User-Name': NAME };
}

describe('POST /captures/:id/interrupt (e2e) — REQ-09', () => {
  let app: INestApplication;
  let directory: string;
  let credits: InMemoryCreditsGateway;
  let records: InMemoryRecordStore;

  beforeAll(async () => {
    directory = await mkdtemp(join(tmpdir(), 'capture-interrupt-e2e-'));
    process.env.CAPTURE_DB_PATH = join(directory, 'captures.json');
    process.env.CAPTURE_STORAGE_DIR = join(directory, 'storage');
    process.env.INTEGRITY_SIGNING_SECRET = SECRET;

    credits = new InMemoryCreditsGateway();
    records = new InMemoryRecordStore();

    const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(CreditsGateway)
      .useValue(credits)
      .overrideProvider(RecordStore)
      .useValue(records)
      .compile();

    app = moduleRef.createNestApplication();
    app.useGlobalPipes(
      new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true }),
    );
    await app.init();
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

  async function startVideo(): Promise<string> {
    const response = await request(server())
      .post('/captures')
      .set(headers())
      .send({ url: 'https://exemplo.com', title: 'Vídeo', type: 'VIDEO' })
      .expect(201);

    return response.body.id;
  }

  it('interrompe a gravação, libera a reserva e marca o registro como falho', async () => {
    const id = await startVideo();

    const response = await request(server())
      .post(`/captures/${id}/interrupt`)
      .set(headers())
      .expect(200);

    expect(response.body).toMatchObject({ status: 'INTERRUPTED', creditState: 'RELEASED' });
    expect((await records.findById(id))?.status).toBe(2);
  });

  it('é idempotente quando a captura já está interrompida', async () => {
    const id = await startVideo();
    await request(server()).post(`/captures/${id}/interrupt`).set(headers()).expect(200);

    const again = await request(server())
      .post(`/captures/${id}/interrupt`)
      .set(headers())
      .expect(200);

    expect(again.body).toMatchObject({ status: 'INTERRUPTED', creditState: 'RELEASED' });
  });

  it('deixa a liberação pendente quando o Créditos está indisponível', async () => {
    const id = await startVideo();
    credits.setUnavailable(true);

    const response = await request(server())
      .post(`/captures/${id}/interrupt`)
      .set(headers())
      .expect(200);

    credits.setUnavailable(false);

    expect(response.body).toMatchObject({
      status: 'INTERRUPTED',
      creditState: 'RELEASE_PENDING',
    });
  });

  it('responde 409 ao interromper captura concluída', async () => {
    const created = await request(server())
      .post('/captures')
      .set(headers())
      .send({ url: 'https://exemplo.com', title: 'Pronta', type: 'VIDEO' })
      .expect(201);

    await app.get(OpenCaptureSessionService).execute(USER, created.body.id);
    await request(server())
      .post(`/captures/${created.body.id}/complete`)
      .set(headers())
      .expect(200);

    await request(server())
      .post(`/captures/${created.body.id}/interrupt`)
      .set(headers())
      .expect(409);
  });

  it('responde 404 para captura de outro usuário', async () => {
    const id = await startVideo();

    await request(server()).post(`/captures/${id}/interrupt`).set(headers(OTHER)).expect(404);
  });

  it('responde 401 sem X-User-Id', async () => {
    const id = await startVideo();

    await request(server()).post(`/captures/${id}/interrupt`).expect(401);
  });
});
