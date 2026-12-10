import { ArgumentsHost, Catch, ExceptionFilter, HttpStatus } from '@nestjs/common';
import type { Response } from 'express';
import {
  InvalidRecordsQuery,
  RecordNotFound,
  RecordsStoreUnavailable,
} from '../../domain/errors.js';

@Catch(RecordNotFound, InvalidRecordsQuery, RecordsStoreUnavailable)
export class RecordsExceptionFilter implements ExceptionFilter {
  catch(
    exception: RecordNotFound | InvalidRecordsQuery | RecordsStoreUnavailable,
    host: ArgumentsHost,
  ): void {
    const ctx = host.switchToHttp();
    const response = ctx.getResponse<Response>();
    const statusCode = statusFor(exception);

    response.status(statusCode).json({
      statusCode,
      error: exception.name,
      message: exception.message,
    });
  }
}

function statusFor(exception: Error): number {
  if (exception instanceof RecordNotFound) return HttpStatus.NOT_FOUND;
  if (exception instanceof RecordsStoreUnavailable) return HttpStatus.SERVICE_UNAVAILABLE;

  return HttpStatus.BAD_REQUEST;
}
