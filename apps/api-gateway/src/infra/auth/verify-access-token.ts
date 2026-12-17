import type { TokenPayload, RevokedTokenRepository, TokenVerificator } from '../../domain/outbound-ports.js';

export type TokenFailure =
  | 'Invalid or expired token'
  | 'Invalid token payload'
  | 'Token is revoked';

export class TokenAuthenticationError extends Error {
  constructor(readonly reason: TokenFailure) {
    super(reason);
    this.name = 'TokenAuthenticationError';
  }
}

export function verifyAccessToken(
  token: string,
  verificator: TokenVerificator,
  revokedTokens: RevokedTokenRepository,
): TokenPayload {
  let payload: TokenPayload;

  try {
    payload = verificator.verify(token);
  } catch {
    throw new TokenAuthenticationError('Invalid or expired token');
  }

  if (
    !payload.sub ||
    !payload.jti ||
    typeof payload.exp !== 'number' ||
    typeof payload.type !== 'number'
  ) {
    throw new TokenAuthenticationError('Invalid token payload');
  }

  if (revokedTokens.isRevoked(payload.jti)) {
    throw new TokenAuthenticationError('Token is revoked');
  }

  return payload;
}
