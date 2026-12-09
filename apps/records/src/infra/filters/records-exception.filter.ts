import { ArgumentsHost, Catch, ExceptionFilter, HttpStatus } from '@nestjs/common';
import type { Response } from 'express';
import { InvalidRecordsQuery, RecordNotFound } from '../../domain/errors.js';

@Catch(RecordNotFound, InvalidRecordsQuery)
export class RecordsExceptionFilter implements ExceptionFilter {
  catch(exception: RecordNotFound | InvalidRecordsQuery, host: ArgumentsHost): void {
    const ctx = host.switchToHttp();
    const response = ctx.getResponse<Response>();
    const statusCode =
      exception instanceof RecordNotFound ? HttpStatus.NOT_FOUND : HttpStatus.BAD_REQUEST;

    response.status(statusCode).json({
      statusCode,
      error: exception.name,
      message: exception.message,
    });
  }
}
