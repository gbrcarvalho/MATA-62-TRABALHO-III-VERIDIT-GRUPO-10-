import { Module } from '@nestjs/common';
import { CaptureModule } from './capture.module.js';
import { HealthController } from './infra/controllers/health.controller.js';

@Module({
  imports: [CaptureModule],
  controllers: [HealthController],
})
export class AppModule {}
