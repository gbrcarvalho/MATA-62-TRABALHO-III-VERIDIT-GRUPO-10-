export const JWT_SECRET_MIN_LENGTH = 32;
export const DEFAULT_JWT_EXPIRATION_SECONDS = 1200;

export const JWT_CONFIG = 'JWT_CONFIG';

export type JwtConfig = {
  secret: string;
  expiresInSeconds: number;
};

/**
 * Lê e valida a configuração JWT. Falha no boot quando o segredo está ausente
 * ou fraco, ou quando `JWT_EXPIRATION` não é um inteiro positivo. A ausência
 * de `JWT_EXPIRATION` usa o padrão de 1200 segundos.
 */
export function loadJwtConfig(env: NodeJS.ProcessEnv = process.env): JwtConfig {
  const secret = env.JWT_SECRET;

  if (!secret || secret.length < JWT_SECRET_MIN_LENGTH) {
    throw new Error(`JWT_SECRET ausente ou fraco (mín. ${JWT_SECRET_MIN_LENGTH} caracteres)`);
  }

  return {
    secret,
    expiresInSeconds: resolveExpirationSeconds(env.JWT_EXPIRATION),
  };
}

function resolveExpirationSeconds(raw: string | undefined): number {
  if (raw === undefined || raw.trim() === '') return DEFAULT_JWT_EXPIRATION_SECONDS;

  const parsed = Number(raw);

  if (!Number.isInteger(parsed) || parsed <= 0) {
    throw new Error('JWT_EXPIRATION inválido: informe um inteiro positivo em segundos');
  }

  return parsed;
}
