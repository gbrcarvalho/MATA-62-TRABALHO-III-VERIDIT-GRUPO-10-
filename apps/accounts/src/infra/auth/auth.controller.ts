import { Body, Controller, HttpCode, Post } from '@nestjs/common';
import { LoginService } from '../../application/login.service.js';
import { accountResponseFrom } from '../account/account-response.dto.js';
import { AuthResponseDto } from './auth-response.dto.js';
import { LoginDto } from './login.dto.js';


@Controller()
export class AuthController {
  constructor(private readonly loginService: LoginService,
  ) {}

  @Post('auth/login')
  @HttpCode(200)
  async login(@Body() dto: LoginDto): Promise<AuthResponseDto> {
    const result = await this.loginService.execute({
      email: dto.email,
      password: dto.password,
    });

    

    return new AuthResponseDto(
      result.accessToken,
      result.tokenType,
      result.expiresIn,
      accountResponseFrom(result.account),
    );
  }
}
