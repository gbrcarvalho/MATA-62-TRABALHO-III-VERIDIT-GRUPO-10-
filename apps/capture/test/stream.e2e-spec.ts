import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { ValidationPipe, type INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { WebSocket } from 'ws';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { AppModule } from '../src/app.module.js';
import { CreditsGateway } from '../src/domain/ports/credits.gateway.js';
import { RecordStore } from '../src/domain/ports/record-store.js';
import { CaptureEngine } from '../src/domain/ports/capture-engine.js';
import type { FakeRemoteBrowserSession } from '../src/infra/engine/fake-capture.engine.js';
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

describe('GET /captures/:id/stream (WebSocket, e2e)', () => {
  let app: INestApplication;
  let directory: string;
  let port: number;
  let credits: InMemoryCreditsGateway;

  beforeAll(async () => {
    directory = await mkdtemp(join(tmpdir(), 'capture-stream-e2e-'));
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
    await app.listen(0);
    port = app.getHttpServer().address().port;
  });

  afterAll(async () => {
    await app.close();
    await rm(directory, { recursive: true, force: true });
    delete process.env.CAPTURE_DB_PATH;
    delete process.env.CAPTURE_STORAGE_DIR;
    delete process.env.INTEGRITY_SIGNING_SECRET;
  });

  async function createCapture(): Promise<string> {
    const response = await request(app.getHttpServer())
      .post('/captures')
      .set(headers())
      .send({ url: 'https://exemplo.com', title: 'Sessão', type: 'VIDEO' })
      .expect(201);

    return response.body.id;
  }

  function connect(id: string, requestHeaders: Record<string, string>): WebSocket {
    return new WebSocket(`ws://127.0.0.1:${port}/captures/${id}/stream`, {
      headers: requestHeaders,
    });
  }

  it('recusa upgrade sem headers de identidade', async () => {
    const id = await createCapture();
    const ws = connect(id, {});

    const status = await new Promise<number>((resolve, reject) => {
      ws.once('unexpected-response', (_request, response) => resolve(response.statusCode ?? 0));
      ws.once('open', () => reject(new Error('não deveria abrir')));
      ws.once('error', () => undefined);
    });

    expect(status).toBe(401);
    ws.terminate();
  });

  it('abre a sessão, envia quadros JPEG e aplica entradas; reconecta à mesma sessão', async () => {
    const id = await createCapture();
    const ws = connect(id, headers());
    const messages: Array<{ binary: boolean; data: Buffer }> = [];

    ws.on('message', (data, binary) => {
      messages.push({ binary, data: Buffer.isBuffer(data) ? data : Buffer.from(String(data)) });
    });

    await new Promise<void>((resolve, reject) => {
      ws.once('open', () => resolve());
      ws.once('error', reject);
    });

    await waitFor(() => messages.some((message) => !message.binary));
    const sessionMessage = JSON.parse(
      messages.find((message) => !message.binary)!.data.toString(),
    );
    expect(sessionMessage).toMatchObject({
      type: 'session',
      captureId: id,
      viewport: { width: 1280, height: 720 },
    });

    await waitFor(() => messages.some((message) => message.binary));
    const frame = messages.find((message) => message.binary)!.data;
    expect(frame.subarray(0, 2).toString('hex')).toBe('ffd8');

    ws.send(JSON.stringify({ type: 'mouse', action: 'click', x: 100, y: 200 }));
    ws.send(JSON.stringify({ type: 'text', text: 'olá' }));
    ws.send(JSON.stringify({ type: 'mouse', action: 'click', x: 99999, y: 200 }));

    const engine = app.get(CaptureEngine);
    const original = engine.getSession(id) as FakeRemoteBrowserSession;

    await waitFor(() => original.inputs.length === 2);
    expect(original.inputs).toEqual([
      { type: 'mouse', action: 'click', x: 100, y: 200 },
      { type: 'text', text: 'olá' },
    ]);

    ws.close();
    await waitFor(() => ws.readyState === WebSocket.CLOSED);

    const again = connect(id, headers());
    await new Promise<void>((resolve, reject) => {
      again.once('open', () => resolve());
      again.once('error', reject);
    });

    expect(engine.getSession(id)).toBe(original);
    again.close();
  });

  it('recusa sessão de captura de outro usuário', async () => {
    const id = await createCapture();
    const ws = connect(id, headers(OTHER));

    const code = await new Promise<number>((resolve) => {
      ws.once('close', (closeCode) => resolve(closeCode));
    });

    expect(code).toBe(4404);
  });

  it('fecha o socket com 1008 quando excede o limite de mensagens por segundo', async () => {
    const id = await createCapture();
    const ws = connect(id, headers());

    await new Promise<void>((resolve, reject) => {
      ws.once('open', () => resolve());
      ws.once('error', reject);
    });
    await waitFor(() => {
      const session = (app.get(CaptureEngine).getSession(id) as FakeRemoteBrowserSession | undefined);
      return Boolean(session);
    });
    await new Promise((resolve) => setTimeout(resolve, 50));

    const closed = new Promise<number>((resolve) => {
      ws.once('close', (code) => resolve(code));
    });

    for (let i = 0; i < 250; i += 1) {
      ws.send(JSON.stringify({ type: 'mouse', action: 'move', x: 1, y: 1 }));
    }

    expect(await closed).toBe(1008);
  });
});

async function waitFor(condition: () => boolean, timeoutMs = 3000): Promise<void> {
  const started = Date.now();

  while (!condition()) {
    if (Date.now() - started > timeoutMs) {
      throw new Error('timeout aguardando condição');
    }

    await new Promise((resolve) => setTimeout(resolve, 20));
  }
}
