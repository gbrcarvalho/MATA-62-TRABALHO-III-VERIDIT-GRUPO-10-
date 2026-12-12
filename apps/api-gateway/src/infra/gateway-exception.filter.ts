import { ArgumentsHost, Catch, ExceptionFilter, HttpException, HttpStatus } from '@nestjs/common';
import { Response } from 'express';

type RemoteError = {
  response: {
    data: {
      statusCode: number;
      message: string | string[];
    };
  };
};

type AxiosLikeError = {
  isAxiosError: true;
  code?: string;
  response?: {
    status?: number;
    data?: unknown;
  };
};

function isRemoteError(e: any): e is RemoteError {
  const data = e?.response?.data;
  return (
    Number.isInteger(data?.statusCode) &&
    data.statusCode >= 400 &&
    data.statusCode < 600 &&
    data.message !== undefined
  );
}

function isAxiosLikeError(e: any): e is AxiosLikeError {
  return e?.isAxiosError === true;
}

function messageFromResponseData(data: unknown): string | string[] {
  if (typeof data === 'string' && data.length > 0) {
    return data;
  }

  if (data && typeof data === 'object' && 'message' in data) {
    const message = (data as { message?: unknown }).message;

    if (typeof message === 'string') {
      return message;
    }

    if (Array.isArray(message) && message.every((item) => typeof item === 'string')) {
      return message;
    }
  }

  return 'Upstream service error';
}

function upstreamErrorFor(error: AxiosLikeError): {
  statusCode: number;
  message: string | string[];
} {
  const responseStatus = error.response?.status;

  if (typeof responseStatus === 'number' && responseStatus >= 400 && responseStatus < 600) {
    return {
      statusCode: responseStatus,
      message: messageFromResponseData(error.response?.data),
    };
  }

  if (error.code === 'ECONNABORTED' || error.code === 'ETIMEDOUT') {
    return {
      statusCode: HttpStatus.GATEWAY_TIMEOUT,
      message: 'Upstream service timed out',
    };
  }

  if (error.code === 'ECONNREFUSED' || error.code === 'ENOTFOUND' || error.code === 'EAI_AGAIN') {
    return {
      statusCode: HttpStatus.SERVICE_UNAVAILABLE,
      message: 'Upstream service unavailable',
    };
  }

  return {
    statusCode: HttpStatus.BAD_GATEWAY,
    message: 'Bad gateway',
  };
}

@Catch()
export class GatewayExceptionFilter implements ExceptionFilter {
  catch(exception: unknown, host: ArgumentsHost) {
    let statusCode: number = HttpStatus.INTERNAL_SERVER_ERROR;
    let message: string | string[] = 'Something went wrong';

    if (isRemoteError(exception)) {
      statusCode = exception.response.data.statusCode;
      message = exception.response.data.message;
    } else if (isAxiosLikeError(exception)) {
      const upstreamError = upstreamErrorFor(exception);
      statusCode = upstreamError.statusCode;
      message = upstreamError.message;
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
