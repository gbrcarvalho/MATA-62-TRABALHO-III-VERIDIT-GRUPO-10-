import type { INestApplication } from '@nestjs/common';
import { SwaggerModule } from '@nestjs/swagger';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { configureSwagger } from './swagger.config.js';

describe('configureSwagger', () => {
  const app = {} as INestApplication;

  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllEnvs();
  });

  it('não registra /docs em produção', () => {
    const setup = vi.spyOn(SwaggerModule, 'setup').mockImplementation(() => undefined);
    vi.stubEnv('NODE_ENV', 'production');

    configureSwagger(app);

    expect(setup).not.toHaveBeenCalled();
  });

  it('registra /docs fora de produção', () => {
    const setup = vi.spyOn(SwaggerModule, 'setup').mockImplementation(() => undefined);
    vi.stubEnv('NODE_ENV', 'development');

    configureSwagger(app);

    expect(setup).toHaveBeenCalledWith('docs', app, expect.any(Function));
  });
});
