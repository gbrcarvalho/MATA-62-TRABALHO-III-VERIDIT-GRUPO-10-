import type { ArgumentsHost } from '@nestjs/common';
import { describe, expect, it, vi } from 'vitest';
import { InvalidRecordsQuery, RecordNotFound } from '../../domain/errors.js';
import { RecordsExceptionFilter } from './records-exception.filter.js';

const createHost = () => {
  const response = {
    status: vi.fn().mockReturnThis(),
    json: vi.fn(),
  };

  return {
    response,
    host: {
      switchToHttp: () => ({ getResponse: () => response }),
    } as unknown as ArgumentsHost,
  };
};

describe('RecordsExceptionFilter', () => {
  it('mapeia RecordNotFound para 404', () => {
    const filter = new RecordsExceptionFilter();
    const { response, host } = createHost();

    filter.catch(new RecordNotFound('record-x'), host);

    expect(response.status).toHaveBeenCalledWith(404);
    expect(response.json).toHaveBeenCalledWith({
      statusCode: 404,
      error: 'RecordNotFound',
      message: 'Registro não encontrado: record-x',
    });
  });

  it('mapeia InvalidRecordsQuery para 400', () => {
    const filter = new RecordsExceptionFilter();
    const { response, host } = createHost();

    filter.catch(new InvalidRecordsQuery('page inválida'), host);

    expect(response.status).toHaveBeenCalledWith(400);
    expect(response.json).toHaveBeenCalledWith({
      statusCode: 400,
      error: 'InvalidRecordsQuery',
      message: 'page inválida',
    });
  });
});
