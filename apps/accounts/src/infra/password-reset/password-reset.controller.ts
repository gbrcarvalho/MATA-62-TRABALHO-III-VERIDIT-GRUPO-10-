import { Body, Controller, HttpCode, Post } from '@nestjs/common';
import { RequestPasswordResetService } from '../../application/request-password-reset.service.js';
import { ResetPasswordService } from '../../application/reset-password.service.js';
import { ForgotPasswordDto } from './forgot-password.dto.js';
import { ResetPasswordDto } from './reset-password.dto.js';

export const PASSWORD_RESET_REQUESTED_MESSAGE = 'If the email exists, a reset link has been sent.';
export const PASSWORD_RESET_COMPLETED_MESSAGE = 'Password updated successfully.';

export type PasswordResetMessageResponse = {
  message: string;
};

@Controller()
export class PasswordResetController {
  constructor(
    private readonly requestPasswordResetService: RequestPasswordResetService,
    private readonly resetPasswordService: ResetPasswordService,
  ) {}

  @Post('auth/forgot-password')
  @HttpCode(202)
  async forgotPassword(@Body() dto: ForgotPasswordDto): Promise<PasswordResetMessageResponse> {
    await this.requestPasswordResetService.execute({ email: dto.email });

    return { message: PASSWORD_RESET_REQUESTED_MESSAGE };
  }

  @Post('auth/reset-password')
  @HttpCode(200)
  async resetPassword(@Body() dto: ResetPasswordDto): Promise<PasswordResetMessageResponse> {
    await this.resetPasswordService.execute({ token: dto.token, password: dto.password });

    return { message: PASSWORD_RESET_COMPLETED_MESSAGE };
  }
}
