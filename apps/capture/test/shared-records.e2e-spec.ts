import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { ValidationPipe, type INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { AppModule } from '../src/app.module.js';
import { OpenCaptureSessionService } from '../src/application/open-capture-session.service.js';
import { CreditsGateway } from '../src/domain/ports/credits.gateway.js';
import { InMemoryCreditsGateway } from '../src/infra/gateways/in-memory-credits.gateway.js';

const USER = 'user-1';
const SECRET = 'test-integrity-secret-with-at-least-32-chars';
const SEED = JSON.stringify(
  [
    {
      recordId: 'record-0000',
      userId: USER,
      title: 'Registro do seed',
      startedAt: '2026-11-10T20:21:00.000Z',
      finishedAt: '',
      status: 0,
      dataType: ['IMAGE'],
      nOfImages: 1,
      nOfVideos: 0,
    },
  ],
  null,
  2,
);

function headers() {
  return { 'X-User-Id': USER, 'X-User-Email': 'user@example.com', 'X-User-Name': 'Usuário' };
}

describe('registros compartilhados (e2e) — desvio da ADR-006', () => {
  let app: INestApplication;
  let directory: string;
  let recordsPath: string;
  let seedPath: string;

  beforeAll(async () => {
    directory = await mkdtemp(join(tmpdir(), 'capture-shared-records-'));
    recordsPath = join(directory, 'records.json');
    seedPath = join(directory, 'seed.json');
    await writeFile(seedPath, SEED, 'utf-8');

    process.env.CAPTURE_DB_PATH = join(directory, 'captures.json');
    process.env.CAPTURE_STORAGE_DIR = join(directory, 'storage');
    process.env.RECORDS_DB_PATH = recordsPath;
    process.env.RECORDS_SEED_PATH = seedPath;
    process.env.INTEGRITY_SIGNING_SECRET = SECRET;

    const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(CreditsGateway)
      .useValue(new InMemoryCreditsGateway())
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
    delete process.env.RECORDS_DB_PATH;
    delete process.env.RECORDS_SEED_PATH;
    delete process.env.INTEGRITY_SIGNING_SECRET;
  });

  it('grava a captura concluída no arquivo de registros, sem alterar o seed', async () => {
    const response = await request(app.getHttpServer())
      .post('/captures')
      .set(headers())
      .send({ url: 'https://exemplo.com', title: 'Compartilhado', type: 'SCREENSHOT' })
      .expect(201);

    await app.get(OpenCaptureSessionService).execute(USER, response.body.id);
    await request(app.getHttpServer())
      .post(`/captures/${response.body.id}/screenshots`)
      .set(headers())
      .expect(201);
    await request(app.getHttpServer())
      .post(`/captures/${response.body.id}/complete`)
      .set(headers())
      .expect(200);

    const records = JSON.parse(await readFile(recordsPath, 'utf-8'));
    const written = records.find(
      (record: { recordId: string }) => record.recordId === response.body.id,
    );

    expect(records.map((record: { recordId: string }) => record.recordId)).toContain('record-0000');
    expect(written).toMatchObject({
      userId: USER,
      title: 'Compartilhado',
      status: 1,
      dataType: ['IMAGE', 'VIDEO'],
      nOfImages: 1,
      nOfVideos: 1,
    });
    expect(written.finishedAt).not.toBe('');
    expect(await readFile(seedPath, 'utf-8')).toBe(SEED);
  });

  it('grava a captura interrompida como falha no mesmo arquivo', async () => {
    const response = await request(app.getHttpServer())
      .post('/captures')
      .set(headers())
      .send({ url: 'https://exemplo.com', title: 'Gravação', type: 'VIDEO' })
      .expect(201);

    await request(app.getHttpServer())
      .post(`/captures/${response.body.id}/interrupt`)
      .set(headers())
      .expect(200);

    const records = JSON.parse(await readFile(recordsPath, 'utf-8'));
    const written = records.find(
      (record: { recordId: string }) => record.recordId === response.body.id,
    );

    expect(written).toMatchObject({ status: 2, dataType: ['VIDEO'], nOfVideos: 0 });
  });
});
