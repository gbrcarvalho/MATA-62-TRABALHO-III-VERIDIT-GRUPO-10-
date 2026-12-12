// apps/web/src/services/capture.ts
import { api } from '@/lib/api';

export interface CaptureStatusResponse {
  id: string;
  status: 'PENDING' | 'PROCESSING' | 'COMPLETED' | 'FAILED';
  // Adicione outros campos que o Gabriel retornar (ex: recordId)
}

export const captureService = {
  // 1. Inicia a captura enviando a URL
  startCapture: async (url: string): Promise<{ id: string }> => {
    return api('/captures', {
      method: 'POST',
      body: JSON.stringify({ url }),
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