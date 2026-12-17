// apps/web/src/services/capture.ts
import { api, apiBlob, ApiError } from '@/lib/api';

export type CaptureStatus = 'RESERVED' | 'CAPTURING' | 'SEALING' | 'COMPLETED' | 'INTERRUPTED';

export type CaptureArtifact = {
  name: string;
  mimeType: string;
  size: number;
  sha256: string;
  sealedAt: string;
};

export type VideoMarkers = {
  startMs: number;
  endMs?: number;
};

export interface CaptureResponse {
  id: string;
  status: CaptureStatus;
  creditState: string;
  type: string;
  title: string;
  url: string;
  startedAt: string;
  finishedAt: string | null;
  recordId: string;
  artifacts: CaptureArtifact[];
  manifest: unknown | null;
  videoMarkers: VideoMarkers | null;
}

const API_URL = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:3009';

export function isHttpUrl(value: string): boolean {
  try {
    const { protocol } = new URL(value);
    return protocol === 'http:' || protocol === 'https:';
  } catch {
    return false;
  }
}

export function captureStreamUrl(captureId: string): string {
  const url = new URL(`/captures/${encodeURIComponent(captureId)}/stream`, API_URL);
  url.protocol = url.protocol === 'https:' ? 'wss:' : 'ws:';
  return url.toString();
}

export function captureErrorMessage(err: unknown): string {
  if (!(err instanceof ApiError)) {
    return 'Não foi possível conectar ao servidor. Tente novamente.';
  }
  switch (err.status) {
    case 400:
    case 409:
      return err.message;
    case 401:
      return 'Sua sessão expirou. Faça login novamente.';
    case 404:
      return 'Registro não encontrado.';
    case 422:
      return 'Saldo insuficiente. Compre mais créditos para capturar.';
    case 502:
      return 'O serviço de captura ou de créditos está indisponível. Tente novamente mais tarde.';
    case 504:
      return 'A captura demorou mais do que o esperado. Confira seus registros antes de tentar de novo.';
    default:
      return err.message;
  }
}

export const captureService = {
  // Cria o registro reservando 1 crédito; a sessão interativa abre no WebSocket
  startCapture: async (url: string, title: string): Promise<CaptureResponse> => {
    return api('/captures', {
      method: 'POST',
      body: JSON.stringify({ url, title, type: 'SCREENSHOT' }),
    });
  },

  getCapture: async (captureId: string): Promise<CaptureResponse> => {
    return api(`/captures/${encodeURIComponent(captureId)}`, { method: 'GET' });
  },

  getArtifactBlob: (captureId: string, name: string): Promise<Blob> => {
    return apiBlob(
      `/captures/${encodeURIComponent(captureId)}/artifacts/${encodeURIComponent(name)}`,
    );
  },

  takeScreenshot: async (captureId: string): Promise<unknown> => {
    return api(`/captures/${encodeURIComponent(captureId)}/screenshots`, { method: 'POST' });
  },

  startRecording: async (captureId: string): Promise<CaptureResponse> => {
    return api(`/captures/${encodeURIComponent(captureId)}/recording/start`, { method: 'POST' });
  },

  stopRecording: async (captureId: string): Promise<CaptureResponse> => {
    return api(`/captures/${encodeURIComponent(captureId)}/recording/stop`, { method: 'POST' });
  },

  completeCapture: async (captureId: string): Promise<CaptureResponse> => {
    return api(`/captures/${encodeURIComponent(captureId)}/complete`, { method: 'POST' });
  },

  interruptCapture: async (captureId: string): Promise<CaptureResponse> => {
    return api(`/captures/${encodeURIComponent(captureId)}/interrupt`, { method: 'POST' });
  },
};
