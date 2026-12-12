import { ArgumentsHost, Catch, ExceptionFilter, HttpException, HttpStatus } from '@nestjs/common';
import { Response } from 'express';
import {
  CpfAlreadyInUse,
  EmailAlreadyInUse,
  InvalidCredentials,
  InvalidLawyerOab,
  InvalidPasswordResetToken,
  WeakPassword,
} from '../../domain/errors.js';

@Catch()
export class AccountsExceptionFilter implements ExceptionFilter {
  catch(exception: unknown, host: ArgumentsHost) {
    let statusCode: number = HttpStatus.INTERNAL_SERVER_ERROR;
    let message: string | string[] = 'Something went wrong';

    if (exception instanceof EmailAlreadyInUse || exception instanceof CpfAlreadyInUse) {
      statusCode = HttpStatus.CONFLICT;
      message = exception.message;
    } else if (exception instanceof InvalidCredentials) {
      statusCode = HttpStatus.UNAUTHORIZED;
      message = exception.message;
    } else if (exception instanceof InvalidLawyerOab) {
      statusCode = HttpStatus.BAD_REQUEST;
      message = exception.message;
    } else if (exception instanceof WeakPassword) {
      statusCode = HttpStatus.UNPROCESSABLE_ENTITY;
      message = exception.reasons;
    } else if (exception instanceof InvalidPasswordResetToken) {
      statusCode = HttpStatus.BAD_REQUEST;
      message = exception.message;
    } else if (exception instanceof HttpException) {
      statusCode = exception.getStatus();
      const body = exception.getResponse();
      message = typeof body === 'string' ? body : (body as any).message;
    }

    const ctx = host.switchToHttp();
    const response = ctx.getResponse<Response>();

    response.status(statusCode).json({
      statusCode,
      message,
      timestamp: new Date().toISOString(),
    });
  }
}
