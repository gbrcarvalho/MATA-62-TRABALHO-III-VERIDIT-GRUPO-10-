import { Injectable } from '@nestjs/common';
import { InvalidPasswordResetToken, WeakPassword } from '../domain/errors.js';
import {
  AccountRepository,
  PasswordHasher,
  PasswordResetTokenGenerator,
  PasswordResetTokenRepository,
} from '../domain/outbound-ports.js';
import { passwordStrengthErrors } from '../domain/password-policy.js';

export type ResetPasswordInput = {
  token: string;
  password: string;
};

@Injectable()
export class ResetPasswordService {
  constructor(
    private readonly accountRepository: AccountRepository,
    private readonly tokenRepository: PasswordResetTokenRepository,
    private readonly tokenGenerator: PasswordResetTokenGenerator,
    private readonly passwordHasher: PasswordHasher,
  ) {}

  async execute(input: ResetPasswordInput): Promise<void> {
    const tokenHash = this.tokenGenerator.hash(input.token);
    const storedToken = await this.tokenRepository.findByTokenHash(tokenHash);

    if (!storedToken || storedToken.expiresAt.getTime() <= Date.now()) {
      throw new InvalidPasswordResetToken();
    }

    const account = await this.accountRepository.findById(storedToken.userId);
    if (!account) throw new InvalidPasswordResetToken();

    // A política é validada antes de consumir o token: a mesma solicitação pode
    // ser reaproveitada enquanto o token estiver válido.
    const passwordErrors = passwordStrengthErrors(input.password);
    if (passwordErrors.length > 0) throw new WeakPassword(passwordErrors);

    const passwordHash = await this.passwordHasher.hash(input.password);

    await this.accountRepository.updatePassword(account.id, passwordHash);
    await this.tokenRepository.deleteByUserId(account.id);
  }
}
