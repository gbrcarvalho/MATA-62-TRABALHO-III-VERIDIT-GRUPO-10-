import { createHash, randomBytes } from 'node:crypto';
import { Injectable } from '@nestjs/common';
import { GeneratedPasswordResetToken } from '../../domain/password-reset.js';
import { PasswordResetTokenGenerator } from '../../domain/outbound-ports.js';

export const PASSWORD_RESET_TOKEN_BYTES = 32;

@Injectable()
export class CryptoPasswordResetTokenGenerator implements PasswordResetTokenGenerator {
  generate(): GeneratedPasswordResetToken {
    const token = randomBytes(PASSWORD_RESET_TOKEN_BYTES).toString('base64url');

    return { token, tokenHash: this.hash(token) };
  }

  hash(token: string): string {
    return createHash('sha256').update(token).digest('hex');
  }
}
