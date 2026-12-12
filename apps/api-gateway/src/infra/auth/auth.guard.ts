import { CanActivate, ExecutionContext, Injectable, UnauthorizedException } from '@nestjs/common';
import { Request } from 'express';
import {
  RevokedTokenRepository,
  TokenPayload,
  TokenVerificator,
} from '../../domain/outbound-ports.js';

export type AuthenticatedRequest = Request & { user: TokenPayload };

@Injectable()
export class AuthGuard implements CanActivate {
  constructor(
    private readonly tokenVerificator: TokenVerificator,
    private readonly revokedTokenRepository: RevokedTokenRepository,
  ) {}

  canActivate(context: ExecutionContext): boolean {
    const request = context.switchToHttp().getRequest<AuthenticatedRequest>();
    const [scheme, token] = request.headers.authorization?.split(' ') ?? [];

    if (scheme?.toLowerCase() !== 'bearer' || !token) {
      throw new UnauthorizedException('Missing or invalid Authorization header');
    }

    let payload: TokenPayload;

    try {
      payload = this.tokenVerificator.verify(token);
    } catch {
      throw new UnauthorizedException('Invalid or expired token');
    }

    if (
      !payload.sub ||
      !payload.jti ||
      typeof payload.exp !== 'number' ||
      typeof payload.type !== 'number'
    ) {
      throw new UnauthorizedException('Invalid token payload');
    }

    if (this.revokedTokenRepository.isRevoked(payload.jti)) {
      throw new UnauthorizedException('Token is revoked');
    }

    request.user = payload;

    return true;
  }
}
