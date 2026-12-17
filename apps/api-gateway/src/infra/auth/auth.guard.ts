import { CanActivate, ExecutionContext, Injectable, UnauthorizedException } from '@nestjs/common';
import { Request } from 'express';
import {
  RevokedTokenRepository,
  TokenPayload,
  TokenVerificator,
} from '../../domain/outbound-ports.js';
import {
  TokenAuthenticationError,
  verifyAccessToken,
} from './verify-access-token.js';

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

    try {
      request.user = verifyAccessToken(token, this.tokenVerificator, this.revokedTokenRepository);
    } catch (error) {
      if (error instanceof TokenAuthenticationError) {
        throw new UnauthorizedException(error.reason);
      }
      throw error;
    }

    return true;
  }
}
