import { GeneratedPasswordResetToken } from '../../src/domain/password-reset.js';
import { PasswordResetTokenGenerator } from '../../src/domain/outbound-ports.js';

export class FakePasswordResetTokenGenerator implements PasswordResetTokenGenerator {
  private sequence = 0;

  generate(): GeneratedPasswordResetToken {
    const token = `reset-token-${++this.sequence}`;
    return { token, tokenHash: this.hash(token) };
  }

  hash(token: string): string {
    return `hashed:${token}`;
  }

  reset(): void {
    this.sequence = 0;
  }
}
