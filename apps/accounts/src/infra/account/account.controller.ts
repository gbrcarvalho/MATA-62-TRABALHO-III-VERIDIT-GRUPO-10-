import { Body, Controller, Post } from '@nestjs/common';
import { CreateAccountService } from '../../application/create-account.service.js';
import { accountTypeByName } from '../../domain/account-type.js';
import { AccountResponseDto, accountResponseFrom } from './account-response.dto.js';
import { CreateAccountDto } from './create-account.dto.js';

@Controller()
export class AccountController {
  constructor(private readonly createAccountService: CreateAccountService) {}

  @Post('accounts')
  async create(@Body() dto: CreateAccountDto): Promise<AccountResponseDto> {
    const type = accountTypeByName(dto.type);

    const account = await this.createAccountService.execute({
      name: dto.name,
      email: dto.email,
      password: dto.password,
      cpf: dto.cpf,
      type: type.code,
      attributes: { oab: dto.oab ?? null },
    });

    return accountResponseFrom(account);
  }
}
