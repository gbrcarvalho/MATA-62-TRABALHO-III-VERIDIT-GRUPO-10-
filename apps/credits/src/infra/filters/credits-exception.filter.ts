import { ExceptionFilter, Catch, ArgumentsHost, HttpStatus } from '@nestjs/common';
import { Response } from 'express';
import {
  PackageNotFound,
  PurchaseNotFound,
  InvalidBillingData,
  InsufficientCredits,
  ReservationNotFound,
  ReservationAlreadySettled,
} from '../../domain/errors.js';

@Catch(
  PackageNotFound,
  PurchaseNotFound,
  InvalidBillingData,
  InsufficientCredits,
  ReservationNotFound,
  ReservationAlreadySettled,
)
export class CreditsExceptionFilter implements ExceptionFilter {
  catch(exception: Error, host: ArgumentsHost): void {
    const ctx = host.switchToHttp();
    const response = ctx.getResponse<Response>();

    const statusMap: Record<string, number> = {
      PackageNotFound: HttpStatus.NOT_FOUND,
      PurchaseNotFound: HttpStatus.NOT_FOUND,
      InvalidBillingData: HttpStatus.UNPROCESSABLE_ENTITY,
      InsufficientCredits: HttpStatus.UNPROCESSABLE_ENTITY,
      ReservationNotFound: HttpStatus.NOT_FOUND,
      ReservationAlreadySettled: HttpStatus.CONFLICT,
    };

    const status = statusMap[exception.name] ?? HttpStatus.INTERNAL_SERVER_ERROR;

    response.status(status).json({
      statusCode: status,
      error: exception.name,
      message: exception.message,
    });
  }
}
