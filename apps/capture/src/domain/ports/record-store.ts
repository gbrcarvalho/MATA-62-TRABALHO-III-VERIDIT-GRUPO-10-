export type RecordStatus = 0 | 1 | 2;
export type RecordDataType = 'IMAGE' | 'VIDEO';

export const RECORD_STATUS = {
  IN_PROGRESS: 0,
  COMPLETED: 1,
  FAILED: 2,
} as const;

export type EvidenceRecord = {
  recordId: string;
  userId: string;
  title: string;
  startedAt: string;
  finishedAt: string;
  status: RecordStatus;
  dataType: RecordDataType[];
  nOfImages: number;
  nOfVideos: number;
};

export abstract class RecordStore {
  abstract save(record: EvidenceRecord): Promise<void>;
  abstract findById(recordId: string): Promise<EvidenceRecord | null>;
}
