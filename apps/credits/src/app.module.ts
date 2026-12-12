import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { ScheduleModule } from '@nestjs/schedule';
import { HealthController } from './infra/controllers/health.controller.js';
import { CreditsModule } from './credits.module.js';

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true }),
    ScheduleModule.forRoot(),
    CreditsModule,
  ],
  controllers: [HealthController],
})
export class AppModule {}
