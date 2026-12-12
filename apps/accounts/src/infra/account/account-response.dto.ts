import { Account } from '../../domain/account.js';
import type { AccountType } from '../../domain/account.js';

/**
 * DTO de saída puro, no mesmo modelo dos demais DTOs do projeto:
 * apenas dados, sem validação nem regra de negócio.
 */
export class AccountResponseDto {
  constructor(
    readonly id: string,
    readonly name: string,
    readonly email: string,
    readonly cpf: string,
    readonly oab: string | null,
    readonly type: AccountType,
    readonly createAt: Date,
  ) {}
}

export function accountResponseFrom(account: Account): AccountResponseDto {
  return new AccountResponseDto(
    account.id,
    account.name,
    account.email,
    account.cpf,
    account.oab,
    account.type,
    account.createdAt,
  );
}
