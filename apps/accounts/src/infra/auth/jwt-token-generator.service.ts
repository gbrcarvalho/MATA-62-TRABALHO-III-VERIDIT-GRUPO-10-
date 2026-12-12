import { randomUUID } from 'node:crypto';
import { Inject, Injectable } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import {
  GeneratedToken,
  TokenGenerationData,
  TokenGenerator,
} from '../../domain/outbound-ports.js';
import { JWT_CONFIG } from './jwt.config.js';
import type { JwtConfig } from './jwt.config.js';

@Injectable()
export class JwtTokenGeneratorService implements TokenGenerator {
  constructor(
    private readonly jwt: JwtService,
    @Inject(JWT_CONFIG) private readonly config: JwtConfig,
  ) {}

  generate(data: TokenGenerationData): GeneratedToken {
    const accessToken = this.jwt.sign(
      { name: data.name, email: data.email, type: data.type },
      {
        algorithm: 'HS256',
        subject: data.userId,
        jwtid: randomUUID(),
        expiresIn: this.config.expiresInSeconds,
      },
    );

    return { accessToken, expiresIn: this.config.expiresInSeconds };
  }
}
