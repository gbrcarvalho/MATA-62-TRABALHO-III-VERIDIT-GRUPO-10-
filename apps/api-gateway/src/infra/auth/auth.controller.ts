import { Body, Controller, HttpCode, Post, Req, UseGuards } from '@nestjs/common';
import { HttpService } from '@nestjs/axios';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { firstValueFrom } from 'rxjs';
import { routes } from '../../routes.js';
import { AuthGuard, type AuthenticatedRequest } from './auth.guard.js';
import { LogoutService } from '../../application/logout.service.js';
import { LoginDto } from '../dtos/login.dto.js';
import { CreateAccountDto } from '../dtos/create-account.dto.js';
import { ForgotPasswordDto } from '../dtos/forgot-password.dto.js';
import { ResetPasswordDto } from '../dtos/reset-password.dto.js';

@ApiTags('auth')
@Controller()
export class AuthController {
  constructor(
    private readonly http: HttpService,
    private readonly logoutService: LogoutService,
  ) {}

  @HttpCode(200)
  @Post('auth/login')
  async login(@Body() body: LoginDto) {
    const { data } = await firstValueFrom(
      this.http.post(routes.auth.login.destiny, body)
    )

    return data
  }

  @HttpCode(201)
  @Post('accounts')
  async createAccount(@Body() body: CreateAccountDto) {
    const { data } = await firstValueFrom(
      this.http.post(routes.accounts.destiny, body)
    )

    return data
  }

  @HttpCode(202)
  @Post('auth/forgot-password')
  async forgotPassword(@Body() body: ForgotPasswordDto) {
    const { data } = await firstValueFrom(
      this.http.post(routes.auth.forgotPassword.destiny, body)
    )

    return data
  }

  @HttpCode(200)
  @Post('auth/reset-password')
  async resetPassword(@Body() body: ResetPasswordDto) {
    const { data } = await firstValueFrom(
      this.http.post(routes.auth.resetPassword.destiny, body)
    )

    return data
  }

  @UseGuards(AuthGuard)
  @ApiBearerAuth()
  @HttpCode(200)
  @Post('auth/logout')
  async logout(@Req() request: AuthenticatedRequest) {
    const { jti, exp } = request.user

    this.logoutService.execute(jti, exp)
  }
}
