import { PasswordResetToken } from '../../src/domain/password-reset.js';
import { PasswordResetTokenRepository } from '../../src/domain/outbound-ports.js';

export class FakePasswordResetTokenRepository implements PasswordResetTokenRepository {
  tokens: PasswordResetToken[] = [];
  deletedUserIds: string[] = [];

  async save(token: PasswordResetToken): Promise<void> {
    const existing = this.tokens.findIndex((item) => item.tokenHash === token.tokenHash);
    if (existing >= 0) {
      this.tokens[existing] = token;
      return;
    }

    this.tokens.push(token);
  }

  async findByTokenHash(tokenHash: string): Promise<PasswordResetToken | undefined> {
    return this.tokens.find((token) => token.tokenHash === tokenHash);
  }

  async deleteByUserId(userId: string): Promise<void> {
    this.deletedUserIds.push(userId);
    this.tokens = this.tokens.filter((token) => token.userId !== userId);
  }

  reset(): void {
    this.tokens = [];
    this.deletedUserIds = [];
  }
}
