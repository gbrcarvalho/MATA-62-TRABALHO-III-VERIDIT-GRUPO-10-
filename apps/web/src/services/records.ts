// apps/web/src/services/records.ts
import type { Record } from '@/types/record';

const RECORDS_API_URL = process.env.NEXT_PUBLIC_RECORDS_API_URL ?? 'http://localhost:3002';

// Array em memória para guardar as capturas simuladas na sessão atual
let MOCK_RECORDS: Record[] = [];

// Gera dados iniciais falsos se estiver vazio (apenas para testar a paginação)
if (MOCK_RECORDS.length === 0) {
  for (let i = 1; i <= 25; i++) {
    MOCK_RECORDS.push({
      id: `mock-${i}`,
      title: `Contrato de Honorários #${i}`,
      description: `Processo referente ao cliente ${i}.`,
      status: i % 2 === 0 ? 'ACTIVE' : 'PENDING',
      createdAt: new Date(Date.now() - i * 86400000).toISOString(),
      clientName: `Cliente ${i}`,
      caseNumber: `PROC-${1000 + i}`,
    });
  }
}

// Interface para os parâmetros de busca
export interface FetchParams {
  page?: number;
  pageSize?: number;
  search?: string;
  status?: string;
}

export async function fetchRecords(userId: string, params: FetchParams = {}): Promise<{ data: Record[], total: number }> {
  const { page = 1, pageSize = 10, search = '', status = 'ALL' } = params;

  try {
    // Tenta buscar do backend real primeiro
    const queryParams = new URLSearchParams({
      page: page.toString(),
      pageSize: pageSize.toString(),
      ...(search ? { search } : {}),
      ...(status !== 'ALL' ? { status } : {}),
    });

    const res = await fetch(`${RECORDS_API_URL}/records?${queryParams.toString()}`, {
      method: 'GET',
      headers: { 'x-user-id': userId },
    });

    if (res.ok) {
      const data = await res.json();
      // Assume que o backend real retorne { items: [], total: X } ou apenas um array
      if (Array.isArray(data)) return { data, total: data.length };
      if (Array.isArray(data.items)) return { data: data.items, total: data.total || data.items.length };
      if (Array.isArray(data.data)) return { data: data.data, total: data.total || data.data.length };
    }
  } catch (err) {
    console.warn("Backend offline. Usando simulação local.");
  }

  // --- LÓGICA DO MOCK (Simulando o backend) ---
  return new Promise((resolve) => {
    setTimeout(() => {
      let filtered = [...MOCK_RECORDS];
      
      // 1. Filtro de Busca
      if (search) {
        filtered = filtered.filter(r => 
          r.title.toLowerCase().includes(search.toLowerCase()) || 
          (r.clientName && r.clientName.toLowerCase().includes(search.toLowerCase()))
        );
      }

      // 2. Filtro de Status
      if (status !== 'ALL') {
        filtered = filtered.filter(r => r.status === status);
      }

      const total = filtered.length;

      // 3. Paginação
      const startIndex = (page - 1) * pageSize;
      const paginatedData = filtered.slice(startIndex, startIndex + pageSize);

      resolve({ data: paginatedData, total });
    }, 500); // Simula latência de rede
  });
}

// Mantenha a função simulateCapture igual à anterior
export async function simulateCapture(): Promise<void> {
  return new Promise((resolve) => {
    setTimeout(() => {
      const newRecord: Record = {
        id: `mock-${Date.now()}`,
        title: 'Nova Captura de Tela',
        description: 'Processamento automático via serviço de captura.',
        status: 'ACTIVE',
        createdAt: new Date().toISOString(),
        clientName: 'Cliente Teste',
        caseNumber: `PROC-${Math.floor(Math.random() * 10000)}`,
      };
      MOCK_RECORDS = [newRecord, ...MOCK_RECORDS];
      resolve();
    }, 2000);
  });
}