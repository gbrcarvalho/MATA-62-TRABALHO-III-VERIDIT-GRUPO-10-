import { randomUUID } from 'node:crypto';
import { Injectable } from '@nestjs/common';
import { Account, CreateAccountInput } from '../domain/account.js';
import { validateAccountAttributes } from '../domain/account-type.js';
import { CpfAlreadyInUse, EmailAlreadyInUse, WeakPassword } from '../domain/errors.js';
import { AccountRepository, PasswordHasher } from '../domain/outbound-ports.js';
import { passwordStrengthErrors } from '../domain/password-policy.js';

@Injectable()
export class CreateAccountService {
  constructor(
    private readonly accountRepository: AccountRepository,
    private readonly passwordHasher: PasswordHasher,
  ) {}

  async execute(input: CreateAccountInput): Promise<Account> {
    const { name, password, cpf, type, attributes } = input;
    const email = input.email.trim().toLowerCase();

    const passwordErrors = passwordStrengthErrors(password);
    if (passwordErrors.length > 0) throw new WeakPassword(passwordErrors);

    const sameEmailAccount = await this.accountRepository.findByEmail(email);
    if (sameEmailAccount) throw new EmailAlreadyInUse();

    /* TODO:
    implementar aqui chamada a serviço externo que valida
    se o email existe.
    */

    const sameCpfAccount = await this.accountRepository.findByCpf(cpf);
    if (sameCpfAccount) throw new CpfAlreadyInUse();

    /* TODO:
    implementar aqui chamada a serviço externo que valida
    se o cpf existe e pertence a pessoa cadastrada.
    */

    validateAccountAttributes(type, attributes);

    const passwordHash = await this.passwordHasher.hash(password);

    const account = new Account(
      randomUUID(),
      name,
      email,
      passwordHash,
      cpf,
      type,
      attributes,
      new Date(),
    );

    await this.accountRepository.create(account);
    return account;
  }
}
