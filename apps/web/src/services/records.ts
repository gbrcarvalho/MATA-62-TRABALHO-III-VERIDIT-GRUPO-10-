import { api } from '@/lib/api';
import type { Record } from '@/types/record';

export interface FetchParams {
  page?: number;
  pageSize?: number;
  search?: string;
  status?: string;
}

function toRecord(item: any): Record {
  return { ...item, id: item.id ?? item.recordId };
}

export async function fetchRecords(userId: string, params: FetchParams = {}): Promise<{ data: Record[], total: number }> {
  const { page = 1, pageSize = 10, search = '', status = 'ALL' } = params;
  const queryParams = new URLSearchParams({
    page: page.toString(),
    pageSize: pageSize.toString(),
    ...(search ? { search } : {}),
    ...(status !== 'ALL' ? { status } : {}),
  });

  try {
    const data = await api<any>(`/records?${queryParams.toString()}`);
    if (Array.isArray(data)) return { data: data.map(toRecord), total: data.length };
    if (Array.isArray(data.items)) return { data: data.items.map(toRecord), total: data.total || data.items.length };
    if (Array.isArray(data._items)) return { data: data._items.map(toRecord), total: data.total || data._items.length };
    if (Array.isArray(data.data)) return { data: data.data.map(toRecord), total: data.total || data.data.length };
    return { data: [], total: 0 };
  } catch (err) {
    console.error("Erro ao buscar registros:", err);
    return { data: [], total: 0 };
  }
}

// Nova função para iniciar e completar a captura
export async function performCapture(): Promise<void> {
  try {
    // 1. Inicia a captura
    const capture = await api<{ id: string }>('/captures', {
      method: 'POST',
    });

    // 2. Simula o processamento (pode ser um setTimeout para dar feedback visual)
    await new Promise((resolve) => setTimeout(resolve, 1500));

    // 3. Completa a captura
    await api(`/captures/${capture.id}/complete`, {
      method: 'POST',
    });
  } catch (err) {
    console.error('Erro no fluxo de captura:', err);
    throw err;
  }
}