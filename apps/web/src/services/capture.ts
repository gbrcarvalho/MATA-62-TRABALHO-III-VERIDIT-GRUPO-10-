// apps/web/src/services/capture.ts
import { api } from '@/lib/api';

export type CaptureStatus = 'RESERVED' | 'CAPTURING' | 'SEALING' | 'COMPLETED' | 'INTERRUPTED';

export interface CaptureStatusResponse {
  id: string;
  status: CaptureStatus;
}

export const captureService = {
  // 1. Inicia a captura de tela enviando URL e título
  startCapture: async (url: string, title: string): Promise<{ id: string }> => {
    return api('/captures', {
      method: 'POST',
      body: JSON.stringify({ url, title, type: 'SCREENSHOT' }),
    });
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