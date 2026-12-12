import { NestFactory } from '@nestjs/core';
import { ValidationPipe } from '@nestjs/common';
import { AppModule } from './app.module.js';

async function bootstrap() {
  const app = await NestFactory.create(AppModule);
  app.enableShutdownHooks();

  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
    }),
  );

  const configuredPort = Number(process.env.CREDITS_SERVICE_PORT ?? 3003);
  const port = Number.isInteger(configuredPort) && configuredPort > 0 ? configuredPort : 3003;

  await app.listen(port);
  console.log(`Credits service running on port ${port}`);
}

void bootstrap();
