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
import { CaptureEngine } from '../src/domain/ports/capture-engine.js';
import { FakeCaptureEngine } from '../src/infra/engine/fake-capture.engine.js';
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

describe('POST /captures/:id/complete (e2e) — REQ-09 / REQ-11a', () => {
  let app: INestApplication;
  let directory: string;
  let credits: InMemoryCreditsGateway;
  let records: InMemoryRecordStore;
  let engine: FakeCaptureEngine;
  let openSession: OpenCaptureSessionService;

  beforeAll(async () => {
    directory = await mkdtemp(join(tmpdir(), 'capture-complete-e2e-'));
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

    engine = app.get(CaptureEngine) as FakeCaptureEngine;
    openSession = app.get(OpenCaptureSessionService);
  });

  afterAll(async () => {
    await app.close();
    await rm(directory, { recursive: true, force: true });
    delete process.env.CAPTURE_DB_PATH;
    delete process.env.CAPTURE_STORAGE_DIR;
    delete process.env.INTEGRITY_SIGNING_SECRET;
  });

  beforeEach(() => {
    engine.failOn = null;
    credits.setUnavailable(false);
    records.setUnavailable(false);
  });

  const server = () => app.getHttpServer();

  async function startVideo(open = true): Promise<string> {
    const response = await request(server())
      .post('/captures')
      .set(headers())
      .send({ url: 'https://exemplo.com', title: 'Vídeo', type: 'VIDEO' })
      .expect(201);

    if (open) await openSession.execute(USER, response.body.id);

    return response.body.id;
  }

  it('conclui a sessão, sela o vídeo e confirma o débito', async () => {
    const id = await startVideo();

    const response = await request(server())
      .post(`/captures/${id}/complete`)
      .set(headers())
      .expect(200);

    expect(response.body).toMatchObject({ status: 'COMPLETED', creditState: 'COMMITTED' });
    expect(response.body.artifacts[0]).toMatchObject({
      name: 'capture.webm',
      mimeType: 'video/webm',
    });
    expect(response.body.manifest.signature).toMatch(/^[0-9a-f]{64}$/);

    const record = await records.findById(id);
    expect(record).toMatchObject({ status: 1, dataType: ['VIDEO'], nOfVideos: 1 });
  });

  it('sela prints numerados e vídeo juntos com os marcadores no manifesto', async () => {
    const id = await startVideo();

    await request(server()).post(`/captures/${id}/screenshots`).set(headers()).expect(201);
    await request(server()).post(`/captures/${id}/screenshots`).set(headers()).expect(201);
    await request(server()).post(`/captures/${id}/recording/start`).set(headers()).expect(200);
    await request(server()).post(`/captures/${id}/recording/stop`).set(headers()).expect(200);

    const response = await request(server())
      .post(`/captures/${id}/complete`)
      .set(headers())
      .expect(200);

    expect(response.body.artifacts.map((item: { name: string }) => item.name)).toEqual([
      'capture.webm',
      'screenshot-001.png',
      'screenshot-002.png',
    ]);
    expect(response.body.manifest.video).toEqual({
      startMs: expect.any(Number),
      endMs: expect.any(Number),
    });
    expect(response.body.manifest.artifacts).toHaveLength(3);

    const record = await records.findById(id);
    expect(record).toMatchObject({
      dataType: ['IMAGE', 'VIDEO'],
      nOfImages: 2,
      nOfVideos: 1,
    });
  });

  it('serve cada artefato pelo nome com verificação de dono', async () => {
    const id = await startVideo();
    await request(server()).post(`/captures/${id}/screenshots`).set(headers()).expect(201);
    await request(server()).post(`/captures/${id}/complete`).set(headers()).expect(200);

    const png = await request(server())
      .get(`/captures/${id}/artifacts/screenshot-001.png`)
      .set(headers())
      .expect(200);
    expect(png.headers['content-type']).toContain('image/png');

    const webm = await request(server())
      .get(`/captures/${id}/artifacts/capture.webm`)
      .set(headers())
      .expect(200);
    expect(webm.headers['content-type']).toContain('video/webm');

    await request(server())
      .get(`/captures/${id}/artifacts/screenshot-001.png`)
      .set(headers(OTHER))
      .expect(404);
    await request(server())
      .get(`/captures/${id}/artifacts/inexistente.png`)
      .set(headers())
      .expect(404);
  });

  it('é idempotente: repetir a conclusão não debita nem sela de novo', async () => {
    const id = await startVideo();
    await request(server()).post(`/captures/${id}/complete`).set(headers()).expect(200);

    const again = await request(server())
      .post(`/captures/${id}/complete`)
      .set(headers())
      .expect(200);

    expect(again.body.status).toBe('COMPLETED');
    expect(again.body.creditState).toBe('COMMITTED');
    expect(again.body.artifacts).toHaveLength(1);
  });

  it('interrompe, libera a reserva e responde 409 ao concluir sem artefatos', async () => {
    const response = await request(server())
      .post('/captures')
      .set(headers())
      .send({ url: 'https://exemplo.com', title: 'Vazia', type: 'VIDEO' })
      .expect(201);

    await request(server())
      .post(`/captures/${response.body.id}/complete`)
      .set(headers())
      .expect(409);

    const after = await request(server())
      .get(`/captures/${response.body.id}`)
      .set(headers())
      .expect(200);
    expect(after.body).toMatchObject({ status: 'INTERRUPTED', creditState: 'RELEASED' });
  });

  it('conclui com débito pendente quando o Créditos está indisponível', async () => {
    const id = await startVideo();
    credits.setUnavailable(true);

    const response = await request(server())
      .post(`/captures/${id}/complete`)
      .set(headers())
      .expect(200);

    credits.setUnavailable(false);

    expect(response.body).toMatchObject({ status: 'COMPLETED', creditState: 'COMMIT_PENDING' });
    expect(response.body.artifacts).toHaveLength(1);
  });

  it('responde 502 quando o registro não é gravado e permite repetir a conclusão', async () => {
    const id = await startVideo();
    records.setUnavailable(true);

    await request(server()).post(`/captures/${id}/complete`).set(headers()).expect(502);

    const pending = await request(server()).get(`/captures/${id}`).set(headers()).expect(200);
    expect(pending.body).toMatchObject({ status: 'SEALING' });

    records.setUnavailable(false);

    const recovered = await request(server())
      .post(`/captures/${id}/complete`)
      .set(headers())
      .expect(200);

    expect(recovered.body).toMatchObject({ status: 'COMPLETED', creditState: 'COMMITTED' });
    expect(recovered.body.artifacts).toHaveLength(1);
  });

  it('responde 502 e interrompe quando o motor não encerra a sessão', async () => {
    const id = await startVideo();
    engine.failOn = 'close';

    await request(server()).post(`/captures/${id}/complete`).set(headers()).expect(502);

    const after = await request(server()).get(`/captures/${id}`).set(headers()).expect(200);
    expect(after.body).toMatchObject({ status: 'INTERRUPTED', creditState: 'RELEASED' });
  });

  it('responde 409 ao concluir captura interrompida', async () => {
    const id = await startVideo();

    await request(server()).post(`/captures/${id}/interrupt`).set(headers()).expect(200);

    await request(server()).post(`/captures/${id}/complete`).set(headers()).expect(409);
  });

  it('responde 404 para captura de outro usuário', async () => {
    const id = await startVideo();

    await request(server()).post(`/captures/${id}/complete`).set(headers(OTHER)).expect(404);
  });

  it('responde 401 sem X-User-Id', async () => {
    const id = await startVideo();

    await request(server()).post(`/captures/${id}/complete`).expect(401);
  });
});
