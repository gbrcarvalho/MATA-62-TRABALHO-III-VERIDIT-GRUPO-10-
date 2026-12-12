import { ArgumentsHost, HttpStatus, NotFoundException } from '@nestjs/common';
import { GatewayExceptionFilter } from './gateway-exception.filter.js';

function createHost() {
  const json = vi.fn();
  const status = vi.fn(() => ({ json }));
  const host = {
    switchToHttp: () => ({
      getResponse: () => ({ status }),
    }),
  } as unknown as ArgumentsHost;

  return { host, status, json };
}

describe('GatewayExceptionFilter', () => {
  const filter = new GatewayExceptionFilter();

  it('should propagate remote error status and message', () => {
    const { host, status, json } = createHost();

    filter.catch({ response: { data: { statusCode: 401, message: 'Unauthorized' } } }, host);

    expect(status).toHaveBeenCalledWith(401);
    expect(json).toHaveBeenCalledWith(
      expect.objectContaining({ statusCode: 401, message: 'Unauthorized' }),
    );
  });

  it('should return 503 when the upstream is unavailable', () => {
    const { host, status, json } = createHost();

    filter.catch({ isAxiosError: true, code: 'ECONNREFUSED' }, host);

    expect(status).toHaveBeenCalledWith(HttpStatus.SERVICE_UNAVAILABLE);
    expect(json).toHaveBeenCalledWith(
      expect.objectContaining({
        statusCode: HttpStatus.SERVICE_UNAVAILABLE,
        message: 'Upstream service unavailable',
      }),
    );
  });

  it('should return 504 when the upstream times out', () => {
    const { host, status, json } = createHost();

    filter.catch({ isAxiosError: true, code: 'ECONNABORTED' }, host);

    expect(status).toHaveBeenCalledWith(HttpStatus.GATEWAY_TIMEOUT);
    expect(json).toHaveBeenCalledWith(
      expect.objectContaining({
        statusCode: HttpStatus.GATEWAY_TIMEOUT,
        message: 'Upstream service timed out',
      }),
    );
  });

  it('should return 502 for other upstream errors', () => {
    const { host, status } = createHost();

    filter.catch({ isAxiosError: true, code: 'ERR_BAD_RESPONSE' }, host);

    expect(status).toHaveBeenCalledWith(HttpStatus.BAD_GATEWAY);
  });

  it('should propagate the upstream HTTP status when the body is not the standard error shape', () => {
    const { host, status, json } = createHost();

    filter.catch(
      {
        isAxiosError: true,
        response: { status: 500, data: { message: 'Internal upstream error' } },
      },
      host,
    );

    expect(status).toHaveBeenCalledWith(500);
    expect(json).toHaveBeenCalledWith(
      expect.objectContaining({ statusCode: 500, message: 'Internal upstream error' }),
    );
  });

  it('should keep HttpException status and message', () => {
    const { host, status, json } = createHost();

    filter.catch(new NotFoundException('Não Encontrado'), host);

    expect(status).toHaveBeenCalledWith(HttpStatus.NOT_FOUND);
    expect(json).toHaveBeenCalledWith(
      expect.objectContaining({ statusCode: HttpStatus.NOT_FOUND, message: 'Não Encontrado' }),
    );
  });

  it('should return 500 for unknown errors', () => {
    const { host, status, json } = createHost();

    filter.catch(new Error('boom'), host);

    expect(status).toHaveBeenCalledWith(HttpStatus.INTERNAL_SERVER_ERROR);
    expect(json).toHaveBeenCalledWith(
      expect.objectContaining({
        statusCode: HttpStatus.INTERNAL_SERVER_ERROR,
        message: 'Something went wrong',
      }),
    );
  });
});
