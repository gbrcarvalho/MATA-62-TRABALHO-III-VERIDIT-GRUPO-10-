import { Module } from '@nestjs/common';
import { CAPTURE_CONFIG, loadCaptureConfig } from './infra/config/capture.config.js';

@Module({
  providers: [{ provide: CAPTURE_CONFIG, useFactory: () => loadCaptureConfig() }],
  exports: [CAPTURE_CONFIG],
})
export class CaptureModule {}
