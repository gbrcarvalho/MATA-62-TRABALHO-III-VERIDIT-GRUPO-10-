import type { DataType } from './data-type.js';
import type { RecordStatus } from './record-status.js';

export interface EvidenceRecord {
  recordId: string;
  userId: string;
  title: string;
  startedAt: string;
  finishedAt: string | null;
  status: RecordStatus;
  dataType: DataType[];
  nOfImages: number;
  nOfVideos: number;
}
