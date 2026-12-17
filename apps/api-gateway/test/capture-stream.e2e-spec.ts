process.env.CAPTURE_SERVICE_PORT = '3995';

import { createServer, type Server } from 'node:http';
import type { INestApplication } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { Test } from '@nestjs/testing';
import { WebSocket, WebSocketServer } from 'ws';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { RevokedTokenRepository } from '../src/domain/outbound-ports.js';

const { GatewayModule } = await import('../src/infra/gateway.module.js');
const { configureApp } = await import('../src/app.config.js');

const UPSTREAM_PORT = 3995;

type UpstreamConnection = {
  captureId: string;
  headers: Record<string, string | string[] | undefined>;
  messages: Array<{ binary: boolean; data: Buffer }>;
  socket: WebSocket;
};

let app: INestApplication;
let jwt: JwtService;
let gatewayUrl: string;
let upstreamHttp: Server;
let upstreamWss: WebSocketServer;
let connections: UpstreamConnection[];
let allUpstreamSockets: WebSocket[];
let allGatewaySockets: WebSocket[];
let upstreamWaiters: Array<(connection: UpstreamConnection) => void>;

beforeAll(async () => {
  connections = [];
  allUpstreamSockets = [];
  allGatewaySockets = [];
  upstreamWaiters = [];
  upstreamWss = new WebSocketServer({ noServer: true });
  upstreamHttp = createServer();

  upstreamHttp.on('upgrade', (request, socket, head) => {
    const url = new URL(request.url ?? '/', 'http://localhost');
    const match = /^\/captures\/([^/]+)\/stream$/.exec(url.pathname);

    if (!match) {
      socket.destroy();
      return;
    }

    upstreamWss.handleUpgrade(request, socket, head, (ws) => {
      const connection: UpstreamConnection = {
        captureId: decodeURIComponent(match[1]),
        headers: request.headers,
        messages: [],
        socket: ws,
      };
      connections.push(connection);
      allUpstreamSockets.push(ws);
      ws.on('message', (data, binary) => {
        connection.messages.push({
          binary,
          data: Buffer.isBuffer(data) ? data : Buffer.from(String(data)),
        });
      });
      for (const waiter of upstreamWaiters.splice(0)) waiter(connection);
    });
  });

  await new Promise<void>((resolve) => upstreamHttp.listen(UPSTREAM_PORT, resolve));

  const moduleRef = await Test.createTestingModule({ imports: [GatewayModule] }).compile();
  jwt = moduleRef.get(JwtService);
  app = moduleRef.createNestApplication();
  configureApp(app);
  await app.listen(0);
  gatewayUrl = `ws://127.0.0.1:${(app.getHttpServer().address() as { port: number }).port}`;
});

afterAll(async () => {
  for (const ws of allUpstreamSockets) ws.terminate();
  for (const ws of allGatewaySockets) ws.terminate();
  upstreamWss.close();
  upstreamHttp.closeAllConnections?.();
  await new Promise<void>((resolve) => upstreamHttp.close(() => resolve()));
  await app.close();
});

beforeEach(() => {
  connections.length = 0;
});

function signToken(overrides: Partial<{ sub: string; jti: string }> = {}) {
  return jwt.sign({
    sub: overrides.sub ?? 'user-1',
    name: 'Maria Silva',
    email: 'user@example.com',
    type: 0,
    jti: overrides.jti ?? `stream-token-${Math.random().toString(36).slice(2)}`,
  });
}

function connectGateway(id: string, headers: Record<string, string> = {}): WebSocket {
  const ws = new WebSocket(`${gatewayUrl}/captures/${id}/stream`, { headers });
  allGatewaySockets.push(ws);
  return ws;
}

function waitForUpstream(): Promise<UpstreamConnection> {
  if (connections.length > 0) return Promise.resolve(connections[connections.length - 1]);

  return new Promise((resolve) => upstreamWaiters.push(resolve));
}

function waitForOpen(ws: WebSocket): Promise<void> {
  if (ws.readyState === WebSocket.OPEN) return Promise.resolve();

  return new Promise((resolve, reject) => {
    ws.once('open', () => resolve());
    ws.once('error', reject);
  });
}

function waitForClose(ws: WebSocket): Promise<number> {
  return new Promise((resolve) => ws.once('close', (code) => resolve(code)));
}

async function waitFor(condition: () => boolean, timeoutMs = 3000): Promise<void> {
  const started = Date.now();

  while (!condition()) {
    if (Date.now() - started > timeoutMs) throw new Error('timeout aguardando condição');
    await new Promise((resolve) => setTimeout(resolve, 20));
  }
}

describe('GET /captures/:id/stream WebSocket proxy (e2e)', () => {
  it('rejeita token inválido com 4401 e não conecta ao upstream', async () => {
    const ws = connectGateway('capture-1');
    await waitForOpen(ws);

    const closed = waitForClose(ws);
    ws.send(JSON.stringify({ token: 'token-invalido' }));

    expect(await closed).toBe(4401);
    expect(connections).toHaveLength(0);
  });

  it('rejeita token revogado com 4401', async () => {
    const token = signToken({ jti: 'revoked-stream-token' });
    app
      .get(RevokedTokenRepository)
      .revoke('revoked-stream-token', Math.floor(Date.now() / 1000) + 3600);

    const ws = connectGateway('capture-1');
    await waitForOpen(ws);

    const closed = waitForClose(ws);
    ws.send(JSON.stringify({ token }));

    expect(await closed).toBe(4401);
    expect(connections).toHaveLength(0);
  });

  it('rejeita primeira mensagem sem token', async () => {
    const ws = connectGateway('capture-1');
    await waitForOpen(ws);

    const closed = waitForClose(ws);
    ws.send(JSON.stringify({}));

    expect(await closed).toBe(4401);
  });

  it('injeta identidade do token e ignora headers de identidade do cliente', async () => {
    const token = signToken({ sub: 'user-42', jti: 'valid-stream-token-1' });
    const ws = connectGateway('capture-7', {
      'X-User-Id': 'attacker',
      'X-User-Email': 'attacker@example.com',
      'X-User-Name': 'Attacker',
    });
    await waitForOpen(ws);

    const upstreamPromise = waitForUpstream();
    ws.send(JSON.stringify({ token }));
    const upstream = await upstreamPromise;

    expect(upstream.captureId).toBe('capture-7');
    expect(upstream.headers['x-user-id']).toBe('user-42');
    expect(upstream.headers['x-user-email']).toBe('user@example.com');
    expect(upstream.headers['x-user-name']).toBe('Maria Silva');
  });

  it('encaminha mensagens de texto e quadros binários nos dois sentidos', async () => {
    const token = signToken({ sub: 'user-1', jti: 'valid-stream-token-2' });
    const ws = connectGateway('capture-1');
    await waitForOpen(ws);
    const received: Array<{ binary: boolean; data: Buffer }> = [];
    ws.on('message', (data, binary) => {
      received.push({
        binary,
        data: Buffer.isBuffer(data) ? data : Buffer.from(String(data)),
      });
    });

    const upstreamPromise = waitForUpstream();
    ws.send(JSON.stringify({ token }));
    const upstream = await upstreamPromise;

    ws.send(JSON.stringify({ type: 'mouse', action: 'click', x: 10, y: 20 }));
    await waitFor(() => upstream.messages.length === 1);
    expect(JSON.parse(upstream.messages[0].data.toString())).toEqual({
      type: 'mouse',
      action: 'click',
      x: 10,
      y: 20,
    });
    expect(upstream.messages[0].binary).toBe(false);

    upstream.socket.send(Buffer.from([0xff, 0xd8, 0xff]));
    await waitFor(() => received.length === 1);
    expect(received[0].binary).toBe(true);
    expect(received[0].data.subarray(0, 2).toString('hex')).toBe('ffd8');

    const closed = waitForClose(ws);
    upstream.socket.close(4404, 'Não encontrado');
    expect(await closed).toBe(4404);
  });
});
