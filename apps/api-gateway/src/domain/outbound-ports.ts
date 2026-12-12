export type TokenPayload = {
  sub: string;
  name: string;
  email: string;
  // UserType numérico emitido pelo Serviço de Contas: 0 = COMMON, 1 = LAWYER.
  type: number;
  jti: string;
  exp: number;
  iat?: number;
};

export abstract class TokenVerificator {
  abstract verify(token: string): TokenPayload;
}

export abstract class RevokedTokenRepository {
  abstract revoke(jti: string, exp: number): void;
  abstract isRevoked(jti: string): boolean;
}
