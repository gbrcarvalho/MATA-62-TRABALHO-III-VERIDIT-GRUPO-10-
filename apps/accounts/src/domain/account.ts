import { accountTypeByCode, normalizeAccountAttributes } from './account-type.js';
import type { AccountAttributes, AccountType } from './account-type.js';

export { UserType } from './account-type.js';
export type { AccountAttributes, AccountType, AccountTypeName } from './account-type.js';

export type CreateAccountInput = {
  type: AccountType;
  name: string;
  email: string;
  password: string;
  cpf: string;
  /** Campos específicos do tipo de conta (ex.: `{ oab }` para LAWYER). */
  attributes: AccountAttributes;
};

export class Account {
  readonly attributes: AccountAttributes;

  constructor(
    readonly id: string,
    readonly name: string,
    readonly email: string,
    readonly passwordHash: string,
    readonly cpf: string,
    readonly type: AccountType,
    attributes: AccountAttributes,
    readonly createdAt: Date,
  ) {
    const definition = accountTypeByCode(type);
    this.attributes = normalizeAccountAttributes(definition, attributes);
    definition.validate?.(this.attributes);
  }

  /** Atalho mantido para o contrato atual da API (`oab` no topo da resposta). */
  get oab(): string | null {
    return this.attributes.oab ?? null;
  }
}
