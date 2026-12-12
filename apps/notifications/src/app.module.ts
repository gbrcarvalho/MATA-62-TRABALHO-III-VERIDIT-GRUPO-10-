import { Module } from '@nestjs/common';
import { HealthController } from './infra/controllers/health.controller.js';
import { NotificationsModule } from './notifications.module.js';

@Module({
  imports: [NotificationsModule],
  controllers: [HealthController],
})
export class AppModule {}
