import { Logger } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { configureApp } from './app.config.js';
import { AccountsModule } from './infra/accounts.module.js';

async function bootstrap() {
  const configuredPort = Number(process.env.ACCOUNTS_SERVICE_PORT ?? 3001);
  const PORT = Number.isInteger(configuredPort) && configuredPort > 0 ? configuredPort : 3001;

  const app = await NestFactory.create(AccountsModule);
  app.enableShutdownHooks();
  configureApp(app);
  await app.listen(PORT);

  Logger.log(`accounts service running on ${PORT}`);
}
await bootstrap();
