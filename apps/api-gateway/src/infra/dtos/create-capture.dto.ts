import { ApiProperty } from '@nestjs/swagger';

/** Documental: contrato de entrada de `POST /captures`. A validação é do Serviço de Captura. */
export class CreateCaptureDto {
  @ApiProperty({ example: 'https://example.com' })
  url!: string;

  @ApiProperty({ maxLength: 200, example: 'Página de notas' })
  title!: string;

  @ApiProperty({ enum: ['SCREENSHOT', 'VIDEO'] })
  type!: 'SCREENSHOT' | 'VIDEO';
}
