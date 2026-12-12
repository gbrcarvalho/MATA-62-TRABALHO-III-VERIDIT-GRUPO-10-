import { Injectable } from '@nestjs/common';
import { Account } from '../domain/account.js';
import { InvalidCredentials } from '../domain/errors.js';
import { AccountRepository, PasswordHasher, TokenGenerator } from '../domain/outbound-ports.js';

export type LoginCredentials = {
  email: string;
  password: string;
};

export type LoginResult = {
  accessToken: string;
  tokenType: 'Bearer';
  expiresIn: number;
  account: Account;
};

@Injectable()
export class LoginService {
  constructor(
    private readonly accountRepository: AccountRepository,
    private readonly passwordHasher: PasswordHasher,
    private readonly tokenGenerator: TokenGenerator,
  ) {}

  async execute(credentials: LoginCredentials): Promise<LoginResult> {
    const email = credentials.email.trim().toLowerCase();
    const account = await this.accountRepository.findByEmail(email);
    if (!account) throw new InvalidCredentials();

    const passwordMatches = await this.passwordHasher.compare(
      credentials.password,
      account.passwordHash,
    );
    if (!passwordMatches) throw new InvalidCredentials();

    const token = this.tokenGenerator.generate({
      userId: account.id,
      name: account.name,
      email: account.email,
      type: account.type,
    });

    return {
      accessToken: token.accessToken,
      tokenType: 'Bearer',
      expiresIn: token.expiresIn,
      account,
    };
  }
}
