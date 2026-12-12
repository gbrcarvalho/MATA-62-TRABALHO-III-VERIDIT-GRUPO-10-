import {
  IsEmail,
  IsIn,
  IsNotEmpty,
  IsOptional,
  IsString,
  Length,
  Matches,
  IsObject,
} from 'class-validator';

export class BillingDataDto {
  @IsString()
  @IsNotEmpty()
  fullName: string;

  @IsEmail()
  email: string;

  @IsString()
  @IsNotEmpty()
  phone: string;

  @IsString()
  @Length(11, 11)
  @Matches(/^\d{11}$/, { message: 'cpf deve conter 11 dígitos numéricos' })
  cpf: string;

  @IsString()
  @Length(8, 8)
  @Matches(/^\d{8}$/, { message: 'zipCode deve conter 8 dígitos numéricos' })
  zipCode: string;

  @IsString()
  @IsNotEmpty()
  address: string;

  @IsString()
  @IsNotEmpty()
  number: string;

  @IsString()
  @IsOptional()
  complement?: string;

  @IsString()
  @IsNotEmpty()
  neighborhood: string;

  @IsString()
  @IsNotEmpty()
  city: string;

  @IsString()
  @IsNotEmpty()
  state: string;
}

export class CreatePurchaseInputDto {
  @IsString()
  @IsNotEmpty()
  packageId: string;

  @IsIn(['pix', 'mercadopago'])
  paymentProvider: 'pix' | 'mercadopago';

  @IsObject()
  @IsNotEmpty()
  billingData: BillingDataDto;
}
