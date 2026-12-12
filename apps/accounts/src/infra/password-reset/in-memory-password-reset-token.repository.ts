import { Injectable } from '@nestjs/common';
import { PasswordResetToken } from '../../domain/password-reset.js';
import { PasswordResetTokenRepository } from '../../domain/outbound-ports.js';

@Injectable()
export class InMemoryPasswordResetTokenRepository implements PasswordResetTokenRepository {
  private readonly tokens = new Map<string, PasswordResetToken>();

  async save(token: PasswordResetToken): Promise<void> {
    this.removeExpired();

    this.tokens.set(token.tokenHash, token);
  }

  async findByTokenHash(tokenHash: string): Promise<PasswordResetToken | undefined> {
    return this.tokens.get(tokenHash);
  }

  async deleteByUserId(userId: string): Promise<void> {
    for (const [tokenHash, token] of this.tokens) {
      if (token.userId === userId) this.tokens.delete(tokenHash);
    }
  }

  private removeExpired(): void {
    const now = Date.now();

    for (const [tokenHash, token] of this.tokens) {
      if (token.expiresAt.getTime() <= now) this.tokens.delete(tokenHash);
    }
  }
}
