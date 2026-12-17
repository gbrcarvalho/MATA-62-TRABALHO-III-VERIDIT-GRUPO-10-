import { api } from '@/lib/api';
import { RECORD_STATUS, type Record as RecordItem, type RecordStatus } from '@/types/record';

export const RECORD_STATUS_LABEL: Record<RecordStatus, string> = {
  [RECORD_STATUS.IN_PROGRESS]: 'Em andamento',
  [RECORD_STATUS.COMPLETED]: 'Concluído',
  [RECORD_STATUS.FAILED]: 'Falhou',
};

export interface FetchParams {
  page?: number;
  pageSize?: number;
}

type RecordResponse = {
  recordId?: string;
  id?: string;
  title: string;
  startedAt: string;
  finishedAt?: string;
  status: RecordStatus;
  dataType?: string[];
  nOfImages?: number;
  nOfVideos?: number;
};

function toRecord(item: RecordResponse): RecordItem {
  return {
    id: item.recordId ?? item.id ?? '',
    title: item.title,
    startedAt: item.startedAt,
    finishedAt: item.finishedAt ?? '',
    status: item.status,
    dataType: item.dataType,
    nOfImages: item.nOfImages,
    nOfVideos: item.nOfVideos,
  };
}

export async function fetchRecords(params: FetchParams = {}): Promise<{ data: RecordItem[]; total: number }> {
  const { page = 1, pageSize = 10 } = params;
  const query = new URLSearchParams({ page: String(page), pageSize: String(pageSize) });

  const data = await api<{ items: RecordResponse[]; total: number }>(`/records?${query.toString()}`);

  return { data: data.items.map(toRecord), total: data.total };
}

export async function fetchRecordDetail(recordId: string): Promise<RecordItem> {
  const data = await api<RecordResponse>(`/records/${encodeURIComponent(recordId)}`);

  return toRecord(data);
}
