import { Account, UserType } from './account.js';
import {
  GeneratedPasswordResetToken,
  PasswordResetMessage,
  PasswordResetToken,
} from './password-reset.js';

export type TokenGenerationData = {
  userId: string;
  name: string;
  email: string;
  type: UserType;
};

export type GeneratedToken = {
  accessToken: string;
  expiresIn: number;
};

export abstract class AccountRepository {
  abstract findByEmail(email: string): Promise<Account | undefined>;
  abstract findByCpf(cpf: string): Promise<Account | undefined>;
  abstract findById(id: string): Promise<Account | undefined>;
  abstract create(account: Account): Promise<Account>;
  abstract updatePassword(id: string, passwordHash: string): Promise<void>;
}

export abstract class PasswordHasher {
  abstract hash(password: string): Promise<string>;
  abstract compare(password: string, hash: string): Promise<boolean>;
}

export abstract class TokenGenerator {
  abstract generate(data: TokenGenerationData): GeneratedToken;
}

export abstract class PasswordResetTokenRepository {
  abstract save(token: PasswordResetToken): Promise<void>;
  abstract findByTokenHash(tokenHash: string): Promise<PasswordResetToken | undefined>;
  abstract deleteByUserId(userId: string): Promise<void>;
}

export abstract class PasswordResetTokenGenerator {
  abstract generate(): GeneratedPasswordResetToken;
  abstract hash(token: string): string;
}

export abstract class PasswordResetNotifier {
  abstract send(message: PasswordResetMessage): Promise<void>;
}
