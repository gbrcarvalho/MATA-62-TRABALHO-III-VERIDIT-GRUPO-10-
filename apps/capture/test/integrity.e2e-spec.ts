import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { ValidationPipe, type INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { ManifestSigner, sha256, verifyManifest, type IntegrityManifest } from '@veridit/integrity';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { AppModule } from '../src/app.module.js';
import { OpenCaptureSessionService } from '../src/application/open-capture-session.service.js';
import { ArtifactStorage } from '../src/domain/ports/artifact-storage.js';
import { CreditsGateway } from '../src/domain/ports/credits.gateway.js';
import { RecordStore } from '../src/domain/ports/record-store.js';
import { InMemoryCreditsGateway } from '../src/infra/gateways/in-memory-credits.gateway.js';
import { InMemoryRecordStore } from '../src/infra/records/in-memory-record-store.js';

const USER = 'user-1';
const SECRET = 'test-integrity-secret-with-at-least-32-chars';

function headers() {
  return { 'X-User-Id': USER, 'X-User-Email': 'user@example.com', 'X-User-Name': 'Usuário' };
}

describe('integridade dos artefatos (e2e) — ADR-009', () => {
  let app: INestApplication;
  let directory: string;

  beforeAll(async () => {
    directory = await mkdtemp(join(tmpdir(), 'capture-integrity-e2e-'));
    process.env.CAPTURE_DB_PATH = join(directory, 'captures.json');
    process.env.CAPTURE_STORAGE_DIR = join(directory, 'storage');
    process.env.INTEGRITY_SIGNING_SECRET = SECRET;

    const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(CreditsGateway)
      .useValue(new InMemoryCreditsGateway())
      .overrideProvider(RecordStore)
      .useValue(new InMemoryRecordStore())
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

  async function captureScreenshot(title: string): Promise<{ id: string; manifest: IntegrityManifest }> {
    const created = await request(app.getHttpServer())
      .post('/captures')
      .set(headers())
      .send({ url: 'https://exemplo.com', title, type: 'VIDEO' })
      .expect(201);

    await app.get(OpenCaptureSessionService).execute(USER, created.body.id);
    await request(app.getHttpServer())
      .post(`/captures/${created.body.id}/screenshots`)
      .set(headers())
      .expect(201);
    const completed = await request(app.getHttpServer())
      .post(`/captures/${created.body.id}/complete`)
      .set(headers())
      .expect(200);

    return { id: created.body.id, manifest: completed.body.manifest as IntegrityManifest };
  }

  it('cada artefato gravado confere com o hash do manifesto e a assinatura valida', async () => {
    const { id, manifest } = await captureScreenshot('Prova');
    const storage = app.get(ArtifactStorage);
    const signer = app.get(ManifestSigner);

    const image = manifest.artifacts.find((artifact) => artifact.name === 'screenshot-001.png');
    expect(image).toBeDefined();

    const bytes = await storage.read(id, image!.name);
    expect(sha256(bytes)).toBe(image!.sha256);
    expect(bytes.length).toBe(image!.size);
    expect(verifyManifest(manifest, signer)).toBe(true);
  });

  it('detecta adulteração do manifesto', async () => {
    const { manifest } = await captureScreenshot('Adulterada');
    const tampered = structuredClone(manifest);

    tampered.artifacts[0].sha256 = '0'.repeat(64);

    expect(verifyManifest(tampered, app.get(ManifestSigner))).toBe(false);
  });
});
