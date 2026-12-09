import { Injectable, Logger } from '@nestjs/common';
import { PASSWORD_RESET_TOKEN_TTL_MS } from '../domain/password-reset.js';
import {
  AccountRepository,
  PasswordResetNotifier,
  PasswordResetTokenGenerator,
  PasswordResetTokenRepository,
} from '../domain/outbound-ports.js';

export type RequestPasswordResetInput = {
  email: string;
};

@Injectable()
export class RequestPasswordResetService {
  private readonly logger = new Logger(RequestPasswordResetService.name);

  constructor(
    private readonly accountRepository: AccountRepository,
    private readonly tokenRepository: PasswordResetTokenRepository,
    private readonly tokenGenerator: PasswordResetTokenGenerator,
    private readonly notifier: PasswordResetNotifier,
  ) {}

  async execute(input: RequestPasswordResetInput): Promise<void> {
    const email = input.email.trim().toLowerCase();
    const account = await this.accountRepository.findByEmail(email);

    // Responde igual para e-mail existente e inexistente para evitar enumeração.
    if (!account) return;

    await this.tokenRepository.deleteByUserId(account.id);

    const { token, tokenHash } = this.tokenGenerator.generate();
    const expiresAt = new Date(Date.now() + PASSWORD_RESET_TOKEN_TTL_MS);

    await this.tokenRepository.save({ userId: account.id, tokenHash, expiresAt });

    try {
      await this.notifier.send({ name: account.name, to: account.email, token, expiresAt });
    } catch {
      // A falha de envio não pode revelar a existência do e-mail nem quebrar a resposta.
      this.logger.warn('Failed to send the password reset message');
    }
  }
}
