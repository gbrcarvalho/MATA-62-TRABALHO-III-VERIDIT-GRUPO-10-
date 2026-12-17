import { ArgumentsHost, Catch, ExceptionFilter, HttpStatus } from '@nestjs/common';
import type { Response } from 'express';
import {
  ArtifactNotFound,
  ArtifactStorageError,
  CaptureEngineError,
  CaptureNotFound,
  CaptureSessionNotFound,
  CreditReservationAlreadySettled,
  CreditReservationNotFound,
  CreditsUnavailable,
  EmptyCapture,
  InsufficientCredits,
  IntegritySealError,
  InvalidCaptureRequest,
  InvalidCaptureTransition,
  InvalidCaptureUrl,
  InvalidRecordingTransition,
  RecordsUnavailable,
} from '../../domain/errors.js';

const STATUS_BY_ERROR: Record<string, number> = {
  CaptureNotFound: HttpStatus.NOT_FOUND,
  ArtifactNotFound: HttpStatus.NOT_FOUND,
  InvalidCaptureTransition: HttpStatus.CONFLICT,
  CaptureSessionNotFound: HttpStatus.CONFLICT,
  EmptyCapture: HttpStatus.CONFLICT,
  InvalidRecordingTransition: HttpStatus.CONFLICT,
  InvalidCaptureUrl: HttpStatus.BAD_REQUEST,
  InvalidCaptureRequest: HttpStatus.BAD_REQUEST,
  InsufficientCredits: HttpStatus.UNPROCESSABLE_ENTITY,
  CreditsUnavailable: HttpStatus.BAD_GATEWAY,
  CreditReservationNotFound: HttpStatus.BAD_GATEWAY,
  CreditReservationAlreadySettled: HttpStatus.CONFLICT,
  RecordsUnavailable: HttpStatus.BAD_GATEWAY,
  CaptureEngineError: HttpStatus.BAD_GATEWAY,
  IntegritySealError: HttpStatus.INTERNAL_SERVER_ERROR,
  ArtifactStorageError: HttpStatus.INTERNAL_SERVER_ERROR,
};

@Catch(
  CaptureNotFound,
  ArtifactNotFound,
  InvalidCaptureTransition,
  CaptureSessionNotFound,
  EmptyCapture,
  InvalidRecordingTransition,
  InvalidCaptureUrl,
  InvalidCaptureRequest,
  InsufficientCredits,
  CreditsUnavailable,
  CreditReservationNotFound,
  CreditReservationAlreadySettled,
  RecordsUnavailable,
  CaptureEngineError,
  IntegritySealError,
  ArtifactStorageError,
)
export class CaptureExceptionFilter implements ExceptionFilter {
  catch(exception: Error, host: ArgumentsHost): void {
    const response = host.switchToHttp().getResponse<Response>();
    const status = STATUS_BY_ERROR[exception.name] ?? HttpStatus.INTERNAL_SERVER_ERROR;

    response.status(status).json({
      statusCode: status,
      error: exception.name,
      message: exception.message,
    });
  }
}
