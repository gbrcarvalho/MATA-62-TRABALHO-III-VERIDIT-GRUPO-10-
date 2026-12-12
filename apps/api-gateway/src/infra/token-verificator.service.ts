import { Injectable } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { TokenPayload, TokenVerificator } from '../domain/outbound-ports.js';

@Injectable()
export class TokenVerificatorService implements TokenVerificator {
  constructor(private readonly jwt: JwtService) {}

  verify(token: string): TokenPayload {
    return this.jwt.verify<TokenPayload>(token, { algorithms: ['HS256'] });
  }
}
