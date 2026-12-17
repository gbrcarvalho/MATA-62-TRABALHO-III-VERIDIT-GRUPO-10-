import {
  Inject,
  Injectable,
  Logger,
  OnApplicationBootstrap,
  OnModuleDestroy,
} from '@nestjs/common';
import { HttpAdapterHost } from '@nestjs/core';
import type { IncomingMessage } from 'node:http';
import type { Duplex } from 'node:stream';
import { WebSocketServer, type WebSocket } from 'ws';
import { GetCaptureService } from '../../application/get-capture.service.js';
import { OpenCaptureSessionService } from '../../application/open-capture-session.service.js';
import { CaptureNotFound } from '../../domain/errors.js';
import { CaptureEngine } from '../../domain/ports/capture-engine.js';
import type { SessionInput } from '../../domain/ports/remote-browser-session.js';
import { CAPTURE_CONFIG, type CaptureConfig } from '../config/capture.config.js';
import { parseSessionInput } from './session-input.js';

const STREAM_PATH = /^\/captures\/([^/]+)\/stream$/;
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const MAX_BUFFERED_BYTES = 1_000_000;
const MAX_MESSAGES_PER_SECOND = 200;

type UpgradeIdentity = {
  userId: string;
  userEmail: string;
  userName: string;
};

@Injectable()
export class CaptureStreamServer implements OnApplicationBootstrap, OnModuleDestroy {
  private readonly logger = new Logger(CaptureStreamServer.name);
  private readonly wss = new WebSocketServer({ noServer: true });
  private readonly clients = new Set<WebSocket>();
  private server?: { on: Function; off: Function };
  private readonly onUpgrade = (request: IncomingMessage, socket: Duplex, head: Buffer) => {
    void this.handleUpgrade(request, socket, head);
  };

  constructor(
    private readonly adapterHost: HttpAdapterHost,
    private readonly openSession: OpenCaptureSessionService,
    private readonly getCapture: GetCaptureService,
    private readonly engine: CaptureEngine,
    @Inject(CAPTURE_CONFIG) private readonly config: CaptureConfig,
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

  private async handleUpgrade(
    request: IncomingMessage,
    socket: Duplex,
    head: Buffer,
  ): Promise<void> {
    const url = new URL(request.url ?? '/', 'http://localhost');
    const match = STREAM_PATH.exec(url.pathname);

    if (!match) {
      reject(socket, 404, 'Not Found');
      return;
    }

    const identity = readIdentity(request.headers);

    if (!identity) {
      reject(socket, 401, 'Unauthorized');
      return;
    }

    const captureId = decodeURIComponent(match[1]);

    this.wss.handleUpgrade(request, socket as never, head, (ws) => {
      this.clients.add(ws);
      ws.once('close', () => this.clients.delete(ws));
      void this.attach(ws, captureId, identity);
    });
  }

  private async attach(
    ws: WebSocket,
    captureId: string,
    identity: UpgradeIdentity,
  ): Promise<void> {
    let session;

    try {
      session = await this.openSession.execute(identity.userId, captureId);
    } catch (error) {
      const code = error instanceof CaptureNotFound ? 4404 : 4409;
      ws.close(code, error instanceof Error ? error.message : 'Falha ao abrir sessão');
      return;
    }

    if (ws.readyState !== ws.OPEN) {
      // O cliente desistiu durante a abertura; a sessão permanece para reconexão.
      return;
    }

    let videoMarkers = null;

    try {
      const capture = await this.getCapture.execute(identity.userId, captureId);
      videoMarkers = capture.videoMarkers ?? null;
    } catch {
      videoMarkers = null;
    }

    ws.send(
      JSON.stringify({
        type: 'session',
        captureId,
        viewport: session.viewport,
        sessionStartedAt: session.startedAt.toISOString(),
        elapsedMs: session.elapsedMs(),
        maxDurationMs: this.config.maxDurationMinutes * 60_000,
        videoMarkers,
      }),
    );

    const unsubscribe = session.onFrame((frame) => {
      if (ws.readyState !== ws.OPEN) return;
      if (ws.bufferedAmount > MAX_BUFFERED_BYTES) return;
      ws.send(frame.data);
    });

    let windowStart = Date.now();
    let messageCount = 0;
    let queue: Promise<void> = Promise.resolve();

    ws.on('message', (data) => {
      const now = Date.now();

      if (now - windowStart >= 1000) {
        windowStart = now;
        messageCount = 0;
      }

      messageCount += 1;
      if (messageCount > MAX_MESSAGES_PER_SECOND) {
        ws.close(1008, 'Limite de mensagens por segundo excedido');
        return;
      }

      let parsed: unknown;

      try {
        parsed = JSON.parse(data.toString());
      } catch {
        return;
      }

      const input = parseSessionInput(parsed, session.viewport);
      if (!input) return;

      queue = queue
        .then(() => session.applyInput(input as SessionInput))
        .catch(() => undefined);
    });

    ws.on('close', () => {
      unsubscribe();
    });

    ws.on('error', () => {
      unsubscribe();
    });
  }
}

function readIdentity(headers: IncomingMessage['headers']): UpgradeIdentity | null {
  const raw = (name: string) => {
    const value = headers[name];
    const first = Array.isArray(value) ? value[0] : value;
    const trimmed = first?.trim();
    return trimmed ? trimmed : undefined;
  };

  const userId = raw('x-user-id');
  const userEmail = raw('x-user-email');
  const userName = raw('x-user-name');

  if (!userId || !userEmail || !EMAIL_PATTERN.test(userEmail) || !userName) return null;

  return { userId, userEmail, userName };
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
