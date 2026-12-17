// apps/web/src/services/capture.ts
import { api, apiBlob, ApiError } from '@/lib/api';

export type CaptureStatus = 'RESERVED' | 'CAPTURING' | 'SEALING' | 'COMPLETED' | 'INTERRUPTED';

export interface CaptureStatusResponse {
  id: string;
  status: CaptureStatus;
}

export function isHttpUrl(value: string): boolean {
  try {
    const { protocol } = new URL(value);
    return protocol === 'http:' || protocol === 'https:';
  } catch {
    return false;
  }
}

export function captureErrorMessage(err: unknown): string {
  if (!(err instanceof ApiError)) {
    return 'Não foi possível conectar ao servidor. Tente novamente.';
  }
  switch (err.status) {
    case 400:
      return err.message;
    case 401:
      return 'Sua sessão expirou. Faça login novamente.';
    case 422:
      return 'Saldo insuficiente. Compre mais créditos para capturar.';
    case 502:
      return 'O serviço de captura ou de créditos está indisponível. Tente novamente mais tarde.';
    case 504:
      return 'A captura demorou mais do que o esperado. Ela pode ter sido concluída: confira seus registros antes de tentar de novo.';
    default:
      return err.message;
  }
}

export const captureService = {
  // 1. Inicia a captura de tela enviando URL e título
  startCapture: async (url: string, title: string): Promise<{ id: string }> => {
    return api('/captures', {
      method: 'POST',
      body: JSON.stringify({ url, title, type: 'SCREENSHOT' }),
    });
  },

  // Imagem capturada (o id do registro é o id da captura)
  getImageBlob: (captureId: string): Promise<Blob> => {
    return apiBlob(`/captures/${encodeURIComponent(captureId)}/artifact`);
  },

  // 2. Verifica o status (usado no polling)
  getStatus: async (captureId: string): Promise<CaptureStatusResponse> => {
    return api(`/captures/${captureId}`, {
      method: 'GET',
    });
  },

  // 3. Finaliza a captura e efetiva o débito do crédito
  completeCapture: async (captureId: string): Promise<void> => {
    return api(`/captures/${captureId}/complete`, {
      method: 'POST',
    });
  },

  // 4. (Opcional) Cancela se der erro
  interruptCapture: async (captureId: string): Promise<void> => {
    return api(`/captures/${captureId}/interrupt`, {
      method: 'POST',
    });
  }
};