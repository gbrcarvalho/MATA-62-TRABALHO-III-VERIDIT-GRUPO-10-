import { InvalidLawyerOab } from './errors.js';

export enum UserType {
  COMMON = 0,
  LAWYER = 1,
}

export type AccountType = UserType;
export type AccountTypeName = keyof typeof UserType;

/** Campos específicos de um tipo de conta (ex.: `oab` para LAWYER). */
export type AccountAttributes = Readonly<Record<string, string | null>>;

export type AccountTypeDefinition = {
  readonly name: AccountTypeName;
  readonly code: AccountType;
  /** Campos aceitos e persistidos para este tipo. */
  readonly acceptedAttributes: readonly string[];
  /** Validação do tipo (campos obrigatórios e regras específicas). Deve lançar um erro de domínio. */
  readonly validate?: (attributes: AccountAttributes) => void;
};

/**
 * Registro de tipos de conta. Para adicionar um novo tipo:
 * 1. inclua o membro no enum `UserType`;
 * 2. inclua a definição abaixo (o `Record` obriga o compilador a cobrar isso);
 * 3. inclua os campos específicos no DTO de entrada (`CreateAccountDto`) e no
 *    mapeamento do `AccountController`.
 *
 * A entidade `Account`, o repositório e os serviços de aplicação não precisam
 * mudar: eles trabalham com `attributes` de forma genérica.
 */
const ACCOUNT_TYPE_DEFINITIONS: Record<AccountTypeName, AccountTypeDefinition> = {
  COMMON: {
    name: 'COMMON',
    code: UserType.COMMON,
    acceptedAttributes: [],
  },
  LAWYER: {
    name: 'LAWYER',
    code: UserType.LAWYER,
    acceptedAttributes: ['oab'],
    validate: (attributes) => {
      /* TODO:
      implementar aqui chamada a serviço externo que valida
      o numero da OAB no que diz respeito a existencia e ao
      pertencimento a pessoa que foi informada.
      */
      const oab = attributes.oab;
      if (typeof oab !== 'string' || oab.trim().length === 0) throw new InvalidLawyerOab();
    },
  },
};

export const ACCOUNT_TYPE_NAMES = Object.keys(ACCOUNT_TYPE_DEFINITIONS) as AccountTypeName[];

export function accountTypeByName(name: AccountTypeName): AccountTypeDefinition {
  return ACCOUNT_TYPE_DEFINITIONS[name];
}

export function accountTypeByCode(code: number): AccountTypeDefinition {
  const definition = Object.values(ACCOUNT_TYPE_DEFINITIONS).find((item) => item.code === code);

  if (!definition) throw new Error(`Unknown account type code: ${code}`);
  return definition;
}

/** Mantém somente os campos aceitos pelo tipo, normalizando ausentes para null. */
export function normalizeAccountAttributes(
  definition: AccountTypeDefinition,
  source: Readonly<Record<string, unknown>>,
): AccountAttributes {
  const normalized: Record<string, string | null> = {};

  for (const key of definition.acceptedAttributes) {
    const value = source[key];
    normalized[key] = typeof value === 'string' ? value : null;
  }

  return normalized;
}

/** Valida os atributos já normalizados para o tipo informado. */
export function validateAccountAttributes(
  type: AccountType,
  attributes: Readonly<Record<string, unknown>>,
): void {
  const definition = accountTypeByCode(type);
  definition.validate?.(normalizeAccountAttributes(definition, attributes));
}
