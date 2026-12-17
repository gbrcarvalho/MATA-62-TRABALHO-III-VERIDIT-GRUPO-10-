import {
  Injectable,
  Logger,
  OnApplicationBootstrap,
  OnModuleDestroy,
} from '@nestjs/common';
import { HttpAdapterHost } from '@nestjs/core';
import type { IncomingMessage } from 'node:http';
import type { Duplex } from 'node:stream';
import { WebSocket, WebSocketServer, type RawData } from 'ws';
import { RevokedTokenRepository, TokenVerificator } from '../../domain/outbound-ports.js';
import { routes } from '../../routes.js';
import {
  TokenAuthenticationError,
  verifyAccessToken,
} from '../auth/verify-access-token.js';

const STREAM_PATH = /^\/captures\/([^/]+)\/stream$/;
const AUTH_TIMEOUT_MS = 5000;

@Injectable()
export class CaptureStreamProxy implements OnApplicationBootstrap, OnModuleDestroy {
  private readonly logger = new Logger(CaptureStreamProxy.name);
  private readonly wss = new WebSocketServer({ noServer: true });
  private readonly clients = new Set<WebSocket>();
  private server?: { on: Function; off: Function };
  private readonly onUpgrade = (request: IncomingMessage, socket: Duplex, head: Buffer) => {
    this.handleUpgrade(request, socket, head);
  };

  constructor(
    private readonly adapterHost: HttpAdapterHost,
    private readonly tokenVerificator: TokenVerificator,
    private readonly revokedTokens: RevokedTokenRepository,
  ) {}

  onApplicationBootstrap(): void {
    const server = this.adapterHost.httpAdapter?.getHttpServer();

    if (!server) return;

    this.server = server;
    server.on('upgrade', this.onUpgrade);
  }

  onModuleDestroy(): void {
    this.server?.off('upgrade', this.onUpgrade);

    for (const client of this.clients) client.terminate();
    this.clients.clear();
    this.wss.close();
  }

  private handleUpgrade(request: IncomingMessage, socket: Duplex, head: Buffer): void {
    const url = new URL(request.url ?? '/', 'http://localhost');
    const match = STREAM_PATH.exec(url.pathname);

    if (!match) {
      reject(socket, 404, 'Not Found');
      return;
    }

    const captureId = decodeURIComponent(match[1]);

    this.wss.handleUpgrade(request, socket as never, head, (client) => {
      this.clients.add(client);
      client.once('close', () => this.clients.delete(client));
      this.waitForAuth(client, captureId);
    });
  }

  private waitForAuth(client: WebSocket, captureId: string): void {
    let authenticated = false;
    const timer = setTimeout(() => {
      if (!authenticated) client.close(4401, 'Authentication timeout');
    }, AUTH_TIMEOUT_MS);
    timer.unref();

    client.once('message', (data) => {
      clearTimeout(timer);
      authenticated = true;

      const token = readToken(data);
      if (!token) {
        client.close(4401, 'Missing token');
        return;
      }

      let payload;

      try {
        payload = verifyAccessToken(token, this.tokenVerificator, this.revokedTokens);
      } catch (error) {
        const reason =
          error instanceof TokenAuthenticationError ? error.reason : 'Invalid or expired token';
        client.close(4401, reason);
        return;
      }

      this.connectUpstream(client, captureId, payload);
    });

    client.once('close', () => clearTimeout(timer));
    client.on('error', () => clearTimeout(timer));
  }

  private connectUpstream(
    client: WebSocket,
    captureId: string,
    payload: { sub: string; email: string; name: string },
  ): void {
    const upstream = new WebSocket(
      `${routes.captures.wsDestiny}/${encodeURIComponent(captureId)}/stream`,
      {
        headers: {
          'X-User-Id': payload.sub,
          'X-User-Email': payload.email ?? '',
          'X-User-Name': payload.name ?? '',
        },
      },
    );

    const pending: Array<{ data: RawData; binary: boolean }> = [];

    client.on('message', (data, binary) => {
      if (upstream.readyState === WebSocket.OPEN) {
        upstream.send(data, { binary });
      } else if (upstream.readyState === WebSocket.CONNECTING) {
        pending.push({ data, binary });
      }
    });

    upstream.on('open', () => {
      for (const item of pending.splice(0)) {
        upstream.send(item.data, { binary: item.binary });
      }
    });

    upstream.on('message', (data, isBinaryFrame) => {
      if (client.readyState === WebSocket.OPEN) {
        client.send(data, { binary: isBinaryFrame });
      }
    });

    upstream.on('close', (code, reason) => {
      if (client.readyState === WebSocket.OPEN) {
        client.close(mapCloseCode(code), reason.toString());
      }
    });

    upstream.on('error', (error) => {
      this.logger.warn(`Falha no WebSocket de captura: ${error.message}`);
      if (client.readyState === WebSocket.OPEN) {
        client.close(1011, 'Capture upstream unavailable');
      }
    });

    client.on('close', (code, reason) => {
      if (upstream.readyState === WebSocket.OPEN || upstream.readyState === WebSocket.CONNECTING) {
        upstream.close(mapCloseCode(code) === code ? code : 1000, reason.toString());
      }
    });

    client.on('error', () => {
      upstream.terminate();
    });
  }
}

function readToken(data: RawData): string | null {
  try {
    const parsed: unknown = JSON.parse(data.toString());

    if (
      typeof parsed === 'object' &&
      parsed !== null &&
      'token' in parsed &&
      typeof (parsed as { token: unknown }).token === 'string'
    ) {
      const token = (parsed as { token: string }).token.trim();
      return token ? token : null;
    }
  } catch {
    return null;
  }

  return null;
}

function mapCloseCode(code: number): number {
  if (code === 4404 || code === 4409 || code === 4401) return code;
  if (code === 1000 || code === 1001) return 1000;
  return 1011;
}

function reject(socket: Duplex, status: number, message: string): void {
  const body = JSON.stringify({ statusCode: status, message });
  socket.write(
    `HTTP/1.1 ${status} ${message}\r\n` +
      'Content-Type: application/json\r\n' +
      `Content-Length: ${Buffer.byteLength(body)}\r\n` +
      'Connection: close\r\n\r\n' +
      body,
  );
  socket.destroy();
}
