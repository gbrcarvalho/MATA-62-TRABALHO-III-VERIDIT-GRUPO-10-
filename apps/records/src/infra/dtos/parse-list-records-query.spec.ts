import { describe, expect, it } from 'vitest';
import { InvalidRecordsQuery } from '../../domain/errors.js';
import { ListRecordsQuery } from '../../domain/list-records.query.js';
import { RecordStatus } from '../../domain/record-status.js';
import { parseListRecordsQuery } from './parse-list-records-query.js';

describe('parseListRecordsQuery', () => {
  it('converte page, pageSize e status', () => {
    const query = parseListRecordsQuery({ page: '2', pageSize: '5', status: 'COMPLETED' });

    expect(query).toBeInstanceOf(ListRecordsQuery);
    expect(query).toEqual(new ListRecordsQuery(2, 5, RecordStatus.COMPLETED));
  });

  it('usa pageSize 10 por padrão', () => {
    const query = parseListRecordsQuery({ page: '1' });

    expect(query.pageSize).toBe(10);
    expect(query.status).toBeUndefined();
  });

  it('interpreta IN_PROGRESS como 0', () => {
    const query = parseListRecordsQuery({ page: '1', status: 'IN_PROGRESS' });

    expect(query.status).toBe(RecordStatus.IN_PROGRESS);
    expect(query.status).toBe(0);
  });

  it('rejeita page ausente', () => {
    expect(() => parseListRecordsQuery({})).toThrow(InvalidRecordsQuery);
  });

  it('rejeita page não numérica', () => {
    expect(() => parseListRecordsQuery({ page: 'abc' })).toThrow(InvalidRecordsQuery);
  });
});
