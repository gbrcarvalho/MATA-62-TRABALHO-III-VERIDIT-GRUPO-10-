import { ApiProperty } from '@nestjs/swagger';

/** Documental: contrato de entrada de `POST /auth/forgot-password`. A validação é do Serviço de Contas. */
export class ForgotPasswordDto {
  @ApiProperty({ example: 'joao@example.com' })
  email!: string;
}
