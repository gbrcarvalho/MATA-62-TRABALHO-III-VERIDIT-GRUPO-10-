import { loadEmailQueueConfig, type EmailQueueConfig } from '@veridit/messaging';

export const CAPTURE_CONFIG = Symbol('CAPTURE_CONFIG');

export type CaptureEngineKind = 'fake' | 'playwright';

export type CaptureConfig = {
  nodeEnv: string;
  port: number;
  engine: CaptureEngineKind;
  storageDir: string;
  captureDbPath: string;
  recordsDbPath: string;
  recordsSeedPath: string;
  creditsServiceUrl: string;
  httpTimeoutMs: number;
  maxDurationMinutes: number;
  streamFps: number;
  reconcileIntervalMinutes: number;
  allowPrivateUrls: boolean;
  integritySecret: string;
  usingDefaultIntegritySecret: boolean;
  queue: EmailQueueConfig;
  playwright: {
    headless: boolean;
    timeoutMs: number;
  };
};

const DEV_INTEGRITY_SECRET = 'veridit-dev-integrity-secret-change-me-0001';
const MIN_INTEGRITY_SECRET_LENGTH = 32;
const DEFAULT_CREDITS_PORT = 3003;

export function loadCaptureConfig(env: NodeJS.ProcessEnv = process.env): CaptureConfig {
  const nodeEnv = optional(env.NODE_ENV) ?? 'development';
  const isProduction = nodeEnv === 'production';

  const integritySecret = optional(env.INTEGRITY_SIGNING_SECRET);

  if (isProduction && !integritySecret) {
    throw new Error('INTEGRITY_SIGNING_SECRET é obrigatória em produção');
  }

  if (integritySecret && integritySecret.length < MIN_INTEGRITY_SECRET_LENGTH) {
    throw new Error(
      `INTEGRITY_SIGNING_SECRET deve ter no mínimo ${MIN_INTEGRITY_SECRET_LENGTH} caracteres`,
    );
  }

  const usingDefaultIntegritySecret = !integritySecret;

  if (usingDefaultIntegritySecret && nodeEnv !== 'test') {
    console.warn(
      'INTEGRITY_SIGNING_SECRET ausente: usando segredo de desenvolvimento. Não use em produção.',
    );
  }

  return {
    nodeEnv,
    port: parsePositiveInt(env.CAPTURE_SERVICE_PORT, 'CAPTURE_SERVICE_PORT', 3005),
    engine: parseEngine(env.CAPTURE_ENGINE),
    storageDir: optional(env.CAPTURE_STORAGE_DIR) ?? './storage',
    captureDbPath: optional(env.CAPTURE_DB_PATH) ?? './database/captures.json',
    recordsDbPath: optional(env.RECORDS_DB_PATH) ?? '../records/database/records.json',
    recordsSeedPath: optional(env.RECORDS_SEED_PATH) ?? '../records/database/seed.json',
    creditsServiceUrl:
      optional(env.CREDITS_SERVICE_URL) ??
      `http://localhost:${parsePositiveInt(env.CREDITS_SERVICE_PORT, 'CREDITS_SERVICE_PORT', DEFAULT_CREDITS_PORT)}`,
    httpTimeoutMs: parsePositiveInt(env.HTTP_TIMEOUT_MS, 'HTTP_TIMEOUT_MS', 5000),
    maxDurationMinutes: parsePositiveInt(
      env.CAPTURE_MAX_DURATION_MINUTES,
      'CAPTURE_MAX_DURATION_MINUTES',
      10,
    ),
    streamFps: parsePositiveInt(env.CAPTURE_STREAM_FPS, 'CAPTURE_STREAM_FPS', 10),
    reconcileIntervalMinutes: parsePositiveInt(
      env.CAPTURE_RECONCILE_INTERVAL_MINUTES,
      'CAPTURE_RECONCILE_INTERVAL_MINUTES',
      5,
    ),
    allowPrivateUrls: optional(env.CAPTURE_ALLOW_PRIVATE_URLS) === 'true',
    integritySecret: integritySecret ?? DEV_INTEGRITY_SECRET,
    usingDefaultIntegritySecret,
    queue: loadEmailQueueConfig(env),
    playwright: {
      headless: optional(env.PLAYWRIGHT_HEADLESS) !== 'false',
      timeoutMs: parsePositiveInt(env.PLAYWRIGHT_TIMEOUT_MS, 'PLAYWRIGHT_TIMEOUT_MS', 30000),
    },
  };
}

function parseEngine(value: string | undefined): CaptureEngineKind {
  const engine = optional(value)?.toLowerCase() ?? 'fake';

  if (engine !== 'fake' && engine !== 'playwright') {
    throw new Error(`CAPTURE_ENGINE inválido: ${value}. Use "fake" ou "playwright"`);
  }

  return engine;
}

function parsePositiveInt(value: string | undefined, name: string, fallback: number): number {
  if (!optional(value)) return fallback;

  const parsed = Number(value);

  if (!Number.isInteger(parsed) || parsed <= 0) {
    throw new Error(`${name} inválido: ${value}. Use um inteiro positivo`);
  }

  return parsed;
}

function optional(value: string | undefined): string | undefined {
  const trimmed = value?.trim();
  return trimmed ? trimmed : undefined;
}
