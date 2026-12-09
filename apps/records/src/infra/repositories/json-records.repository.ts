import { readFile } from 'node:fs/promises';
import { Injectable, OnModuleInit } from '@nestjs/common';
import type { EvidenceRecord } from '../../domain/evidence-record.js';
import type { ListRecordsQuery } from '../../domain/list-records.query.js';
import type { Page } from '../../domain/page.js';
import { RecordsRepository } from '../../domain/ports/records.repository.js';

function paginate<T>(items: T[], page: number, pageSize: number): Page<T> {
  const total = items.length;
  const start = (page - 1) * pageSize;
  const end = start + pageSize;

  return {
    items: items.slice(start, end),
    page,
    pageSize,
    total,
  };
}

@Injectable()
export class JsonRecordsRepository extends RecordsRepository implements OnModuleInit {
  private _inMemoryDb: EvidenceRecord[];
  private readonly _filePath = './database/seed.json';

  async onModuleInit(): Promise<void> {
    this._inMemoryDb = await this._readEvidenceRecords();
  }

  private async _readEvidenceRecords(): Promise<EvidenceRecord[]> {
    try {
      const content = await readFile(this._filePath, 'utf-8');
      return JSON.parse(content) as EvidenceRecord[];
    } catch (err: any) {
      if (err.code === 'ENOENT') return []; // arquivo ainda não existe
      throw err;
    }
  }

  async findPageByUser(
    userId: string,
    query: ListRecordsQuery,
  ): Promise<Page<EvidenceRecord>> {
    const { page, pageSize, status } = query;

    const filteredRecords = this._inMemoryDb.filter(
      (record) =>
        record.userId === userId && (status === undefined || record.status === status),
    );

    const sortedRecords = [...filteredRecords].sort(
      (a, b) => new Date(b.startedAt).getTime() - new Date(a.startedAt).getTime(),
    );

    return paginate(sortedRecords, page, pageSize);
  }

  async findByIdAndUser(recordId: string, userId: string): Promise<EvidenceRecord | undefined> {
    return this._inMemoryDb.find(
      (record) => record.userId === userId && record.recordId === recordId,
    );
  }
}
