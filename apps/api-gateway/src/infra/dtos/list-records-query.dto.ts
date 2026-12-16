import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

/** Documental: query de `GET /records`. A validação é do Serviço de Registros. */
export class ListRecordsQueryDto {
  @ApiProperty({ example: '1', description: 'Número da página.' })
  page!: string;

  @ApiPropertyOptional({ example: '10', description: 'Itens por página (padrão 10).' })
  pageSize?: string;

  @ApiPropertyOptional({ enum: ['IN_PROGRESS', 'COMPLETED', 'FAILED'] })
  status?: 'IN_PROGRESS' | 'COMPLETED' | 'FAILED';
}
