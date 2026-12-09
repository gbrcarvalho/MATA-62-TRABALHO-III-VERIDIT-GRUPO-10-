import { InvalidRecordsQuery } from '../../domain/errors.js';
import { ListRecordsQuery } from '../../domain/list-records.query.js';
import { RecordStatus } from '../../domain/record-status.js';

export function parseListRecordsQuery(
  query: Record<string, string | undefined>,
): ListRecordsQuery {
  const { page, pageSize, status } = query;

  if (!page) throw new InvalidRecordsQuery('A página deve ser informada.');

  const parsedPage = Number(page);
  if (Number.isNaN(parsedPage)) {
    throw new InvalidRecordsQuery('A página informada não é um número válido.');
  }

  const parsedPageSize = Number(pageSize) || 10;

  let parsedStatus: RecordStatus | undefined;
  if (typeof status === 'string' && status in RecordStatus && Number.isNaN(Number(status))) {
    parsedStatus = RecordStatus[status as keyof typeof RecordStatus];
  }

  return new ListRecordsQuery(parsedPage, parsedPageSize, parsedStatus);
}
