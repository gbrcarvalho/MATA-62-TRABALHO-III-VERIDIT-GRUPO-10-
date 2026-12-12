import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module.js';

const DEFAULT_PORT = 3004;

async function bootstrap() {
  const app = await NestFactory.create(AppModule);
  app.enableShutdownHooks();

  const configuredPort = Number(process.env.NOTIFICATIONS_SERVICE_PORT ?? DEFAULT_PORT);
  const port =
    Number.isInteger(configuredPort) && configuredPort > 0 ? configuredPort : DEFAULT_PORT;

  await app.listen(port);
  console.log(`Notifications service running on port ${port}`);
}

bootstrap();
