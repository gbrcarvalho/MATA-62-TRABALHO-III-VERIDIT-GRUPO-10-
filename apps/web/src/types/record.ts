// apps/web/src/types/record.ts

export const RECORD_STATUS = {
  IN_PROGRESS: 0,
  COMPLETED: 1,
  FAILED: 2,
} as const;

export type RecordStatus = (typeof RECORD_STATUS)[keyof typeof RECORD_STATUS];

export interface Record {
  id: string;
  title: string;
  startedAt: string;
  finishedAt: string;
  status: RecordStatus;
  dataType?: string[];
  nOfImages?: number;
  nOfVideos?: number;
}
