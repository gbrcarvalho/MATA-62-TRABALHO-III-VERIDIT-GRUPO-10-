import { ApiProperty } from '@nestjs/swagger';

/** Documental: dados de cobrança do comprador. A validação é do Serviço de Créditos. */
export class BillingDataDto {
  @ApiProperty({ example: 'João da Silva' })
  fullName!: string;

  @ApiProperty({ example: 'joao@example.com' })
  email!: string;

  @ApiProperty({ example: '11999999999' })
  phone!: string;

  @ApiProperty({ example: '12345678909', description: '11 dígitos numéricos.' })
  cpf!: string;

  @ApiProperty({ example: '01310100', description: '8 dígitos numéricos.' })
  zipCode!: string;

  @ApiProperty({ example: 'Avenida Paulista' })
  address!: string;

  @ApiProperty({ example: '1000' })
  number!: string;

  @ApiProperty({ required: false, example: 'Apto 12' })
  complement?: string;

  @ApiProperty({ example: 'Bela Vista' })
  neighborhood!: string;

  @ApiProperty({ example: 'São Paulo' })
  city!: string;

  @ApiProperty({ example: 'SP' })
  state!: string;
}

/** Documental: contrato de entrada de `POST /credits/purchases`. A validação é do Serviço de Créditos. */
export class CreatePurchaseDto {
  @ApiProperty({ example: 'pkg-100' })
  packageId!: string;

  @ApiProperty({ enum: ['pix', 'mercadopago'] })
  paymentProvider!: 'pix' | 'mercadopago';

  @ApiProperty({ type: () => BillingDataDto })
  billingData!: BillingDataDto;
}
