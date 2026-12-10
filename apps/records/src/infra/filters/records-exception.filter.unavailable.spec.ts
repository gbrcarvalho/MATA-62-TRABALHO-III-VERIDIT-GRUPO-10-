import type { ArgumentsHost } from '@nestjs/common';
import { describe, expect, it, vi } from 'vitest';
import { RecordsStoreUnavailable } from '../../domain/errors.js';
import { RecordsExceptionFilter } from './records-exception.filter.js';

describe('RecordsExceptionFilter (armazenamento indisponível)', () => {
  it('mapeia RecordsStoreUnavailable para 503', () => {
    const response = { status: vi.fn().mockReturnThis(), json: vi.fn() };
    const host = {
      switchToHttp: () => ({ getResponse: () => response }),
    } as unknown as ArgumentsHost;

    new RecordsExceptionFilter().catch(new RecordsStoreUnavailable('ocupado'), host);

    expect(response.status).toHaveBeenCalledWith(503);
    expect(response.json).toHaveBeenCalledWith({
      statusCode: 503,
      error: 'RecordsStoreUnavailable',
      message: 'ocupado',
    });
  });
});
