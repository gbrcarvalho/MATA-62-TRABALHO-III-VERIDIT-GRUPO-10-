import {
  DEFAULT_JWT_EXPIRATION_SECONDS,
  JWT_SECRET_MIN_LENGTH,
  loadJwtConfig,
} from './jwt.config.js';

const strongSecret = 'segredo-de-teste-com-pelo-menos-32-caracteres';

describe('loadJwtConfig', () => {
  it('carrega o segredo e a expiração informados', () => {
    const config = loadJwtConfig({ JWT_SECRET: strongSecret, JWT_EXPIRATION: '900' });

    expect(config).toEqual({ secret: strongSecret, expiresInSeconds: 900 });
  });

  it('usa 1200 segundos quando JWT_EXPIRATION não é informado', () => {
    const config = loadJwtConfig({ JWT_SECRET: strongSecret });

    expect(config.expiresInSeconds).toBe(DEFAULT_JWT_EXPIRATION_SECONDS);
  });

  it('usa 1200 segundos quando JWT_EXPIRATION está vazio', () => {
    const config = loadJwtConfig({ JWT_SECRET: strongSecret, JWT_EXPIRATION: '   ' });

    expect(config.expiresInSeconds).toBe(DEFAULT_JWT_EXPIRATION_SECONDS);
  });

  it('falha quando JWT_SECRET está ausente', () => {
    expect(() => loadJwtConfig({})).toThrow(/JWT_SECRET/);
  });

  it(`falha quando JWT_SECRET tem menos de ${JWT_SECRET_MIN_LENGTH} caracteres`, () => {
    expect(() => loadJwtConfig({ JWT_SECRET: 'curto' })).toThrow(/JWT_SECRET/);
  });

  it.each(['0', '-1', '1.5', 'abc', 'NaN', 'Infinity'])(
    'falha quando JWT_EXPIRATION é inválido (%s)',
    (expiration) => {
      expect(() => loadJwtConfig({ JWT_SECRET: strongSecret, JWT_EXPIRATION: expiration })).toThrow(
        /JWT_EXPIRATION/,
      );
    },
  );
});
