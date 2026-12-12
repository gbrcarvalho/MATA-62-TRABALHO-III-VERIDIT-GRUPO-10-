import {
  Controller,
  Get,
  Headers,
  Param,
  Query,
  UnauthorizedException,
  UseFilters,
} from '@nestjs/common';
import { GetRecordDetailService } from '../../application/get-record-detail.service.js';
import { ListRecordsService } from '../../application/list-records.service.js';
import { PaginatedRecordsDto } from '../dtos/paginated-records.dto.js';
import { parseListRecordsQuery } from '../dtos/parse-list-records-query.js';
import { RecordDetailDto } from '../dtos/record-detail.dto.js';
import { RecordListItemDto } from '../dtos/record-list-item.dto.js';
import { RecordsExceptionFilter } from '../filters/records-exception.filter.js';

@Controller('records')
@UseFilters(RecordsExceptionFilter)
export class RecordsController {
  constructor(
    private readonly listRecords: ListRecordsService,
    private readonly getRecordDetail: GetRecordDetailService,
  ) {}

  private requireUserId(userId: string | undefined): string {
    if (!userId) throw new UnauthorizedException('Não Autenticado!');
    return userId;
  }

  @Get()
  async list(
    @Headers('x-user-id') userId: string | undefined,
    @Query() query: Record<string, string>,
  ): Promise<PaginatedRecordsDto<RecordListItemDto>> {
    const uid = this.requireUserId(userId);
    const listQuery = parseListRecordsQuery(query);
    const page = await this.listRecords.execute(uid, listQuery);

    return PaginatedRecordsDto.fromPage(page, (record) => RecordListItemDto.fromRecord(record));
  }

  @Get(':recordId')
  async getById(
    @Headers('x-user-id') userId: string | undefined,
    @Param('recordId') recordId: string,
  ): Promise<RecordDetailDto> {
    const uid = this.requireUserId(userId);
    const record = await this.getRecordDetail.execute(uid, recordId);

    return RecordDetailDto.fromRecord(record);
  }
}
