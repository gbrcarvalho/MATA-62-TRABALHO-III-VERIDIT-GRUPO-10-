import { ValidationPipe } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module.js';
import { loadCaptureConfig } from './infra/config/capture.config.js';

async function bootstrap() {
  const config = loadCaptureConfig();
  const app = await NestFactory.create(AppModule);
  app.enableShutdownHooks();

  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
    }),
  );

  await app.listen(config.port);
  console.log(`Capture service running on port ${config.port}`);
}

void bootstrap();
