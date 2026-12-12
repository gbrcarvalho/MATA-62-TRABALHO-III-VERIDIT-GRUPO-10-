import { Module } from '@nestjs/common';
import { GetRecordDetailService } from './application/get-record-detail.service.js';
import { ListRecordsService } from './application/list-records.service.js';
import { RecordsRepository } from './domain/ports/records.repository.js';
import { RecordsController } from './infra/controllers/records.controller.js';
import { JsonRecordsRepository } from './infra/repositories/json-records.repository.js';

@Module({
  controllers: [RecordsController],
  providers: [
    ListRecordsService,
    GetRecordDetailService,
    {
      provide: RecordsRepository,
      useFactory: () =>
        new JsonRecordsRepository(
          process.env.RECORDS_DB_PATH?.trim() || './database/records.json',
          process.env.RECORDS_SEED_PATH?.trim() || './database/seed.json',
        ),
    },
  ],
})
export class RecordsModule {}
