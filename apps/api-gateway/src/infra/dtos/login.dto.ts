import { ApiProperty } from '@nestjs/swagger';

/** Documental: contrato de entrada de `POST /auth/login`. A validação é do Serviço de Contas. */
export class LoginDto {
  @ApiProperty({ example: 'joao@example.com' })
  email!: string;

  @ApiProperty({ format: 'password', example: '000000' })
  password!: string;
}
