import type { RecordStatus } from './record-status.js';

export class ListRecordsQuery {
  constructor(
    readonly page: number,
    readonly pageSize: number,
    readonly status?: RecordStatus,
  ) {}
}
