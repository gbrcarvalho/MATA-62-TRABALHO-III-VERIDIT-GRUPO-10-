import { IsEmail, IsIn, IsNotEmpty, IsOptional, IsString } from 'class-validator';
import { ACCOUNT_TYPE_NAMES } from '../../domain/account-type.js';
import type { AccountTypeName } from '../../domain/account-type.js';

export class CreateAccountDto {
  @IsString()
  @IsNotEmpty()
  name: string;

  @IsEmail()
  email: string;

  @IsString()
  @IsNotEmpty()
  password: string;

  @IsString()
  @IsNotEmpty()
  cpf: string;

  @IsOptional()
  @IsString()
  oab?: string | null;

  @IsIn(ACCOUNT_TYPE_NAMES)
  type: AccountTypeName;
}
