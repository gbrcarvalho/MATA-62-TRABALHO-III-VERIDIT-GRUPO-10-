import { existsSync } from 'node:fs';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { ValidationPipe, type INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { AppModule } from '../src/app.module.js';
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

describe('POST /captures (e2e) — REQ-08 / REQ-11a', () => {
  let app: INestApplication;
  let directory: string;
  let credits: InMemoryCreditsGateway;
  let records: InMemoryRecordStore;

  beforeAll(async () => {
    directory = await mkdtemp(join(tmpdir(), 'capture-e2e-'));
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

  const server = () => app.getHttpServer();

  async function storedCount(): Promise<number> {
    if (!existsSync(process.env.CAPTURE_DB_PATH!)) return 0;

    const parsed = JSON.parse(await readFile(process.env.CAPTURE_DB_PATH!, 'utf-8'));
    return parsed.length;
  }

  it('responde 401 sem X-User-Id', async () => {
    await request(server())
      .post('/captures')
      .send({ url: 'https://exemplo.com', title: 'T', type: 'SCREENSHOT' })
      .set({ 'X-User-Email': EMAIL, 'X-User-Name': NAME })
      .expect(401);
  });

  it('responde 401 sem X-User-Email ou X-User-Name', async () => {
    await request(server())
      .post('/captures')
      .send({ url: 'https://exemplo.com', title: 'T', type: 'SCREENSHOT' })
      .set({ 'X-User-Id': USER })
      .expect(401);
  });

  it('responde 400 para URL inválida e para tipo inválido', async () => {
    await request(server())
      .post('/captures')
      .set(headers())
      .send({ url: 'http://localhost:3000', title: 'T', type: 'SCREENSHOT' })
      .expect(400);

    await request(server())
      .post('/captures')
      .set(headers())
      .send({ url: 'https://exemplo.com', title: 'T', type: 'PDF' })
      .expect(400);
  });

  it('conclui uma captura de tela e grava o registro', async () => {
    const response = await request(server())
      .post('/captures')
      .set(headers())
      .send({ url: 'https://exemplo.com', title: 'Publicação', type: 'SCREENSHOT' })
      .expect(201);

    expect(response.body).toMatchObject({
      status: 'COMPLETED',
      creditState: 'COMMITTED',
      type: 'SCREENSHOT',
      recordId: response.body.id,
    });
    expect(response.body.artifacts[0]).toMatchObject({
      name: 'capture.png',
      mimeType: 'image/png',
    });
    expect(response.body.manifest.artifacts).toHaveLength(1);

    const record = await records.findById(response.body.id);
    expect(record).toMatchObject({ status: 1, dataType: ['IMAGE'] });
  });

  it('inicia uma gravação em CAPTURING', async () => {
    const response = await request(server())
      .post('/captures')
      .set(headers())
      .send({ url: 'https://exemplo.com', title: 'Vídeo', type: 'VIDEO' })
      .expect(201);

    expect(response.body).toMatchObject({ status: 'CAPTURING', creditState: 'RESERVED' });
  });

  it('responde 422 sem saldo e não persiste a captura', async () => {
    const before = await storedCount();
    credits.setBalance(0);

    await request(server())
      .post('/captures')
      .set(headers())
      .send({ url: 'https://exemplo.com', title: 'Sem saldo', type: 'SCREENSHOT' })
      .expect(422);

    expect(await storedCount()).toBe(before);
    credits.setBalance(10);
  });

  it('responde 502 quando o Créditos está indisponível e não persiste a captura', async () => {
    const before = await storedCount();
    credits.setUnavailable(true);

    await request(server())
      .post('/captures')
      .set(headers())
      .send({ url: 'https://exemplo.com', title: 'Fora', type: 'SCREENSHOT' })
      .expect(502);

    expect(await storedCount()).toBe(before);
    credits.setUnavailable(false);
  });

  it('GET /captures/:id retorna a captura do próprio usuário e 404 para outro', async () => {
    const created = await request(server())
      .post('/captures')
      .set(headers())
      .send({ url: 'https://exemplo.com', title: 'Leitura', type: 'VIDEO' })
      .expect(201);

    const id = created.body.id;

    await request(server()).get(`/captures/${id}`).set(headers()).expect(200);
    await request(server()).get(`/captures/${id}`).set(headers(OTHER)).expect(404);
  });
});
