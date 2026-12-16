import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

/** Documental: contrato de entrada de `POST /accounts`. A validação é do Serviço de Contas. */
export class CreateAccountDto {
  @ApiProperty({ example: 'João da Silva' })
  name!: string;

  @ApiProperty({ example: 'joao@example.com' })
  email!: string;

  @ApiProperty({
    format: 'password',
    description: 'Mínimo de 8 caracteres, com maiúscula, minúscula, número e símbolo.',
  })
  password!: string;

  @ApiProperty({ example: '12345678909' })
  cpf!: string;

  @ApiPropertyOptional({ nullable: true, description: 'Obrigatório para o tipo LAWYER.' })
  oab?: string | null;

  @ApiProperty({ enum: ['COMMON', 'LAWYER'] })
  type!: 'COMMON' | 'LAWYER';
}
