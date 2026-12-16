import { ApiProperty } from '@nestjs/swagger';

/** Documental: contrato de entrada de `POST /auth/reset-password`. A validação é do Serviço de Contas. */
export class ResetPasswordDto {
  @ApiProperty({ description: 'Token recebido por e-mail.' })
  token!: string;

  @ApiProperty({ format: 'password' })
  password!: string;
}
