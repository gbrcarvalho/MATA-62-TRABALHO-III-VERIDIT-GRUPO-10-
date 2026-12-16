import { Logger } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { configureApp } from './app.config.js';
import { GatewayModule } from './infra/gateway.module.js';
import rateLimit from 'express-rate-limit';
import { configureSwagger } from './swagger.config.js';

async function bootstrap() {
  const configuredPort = Number(process.env.API_GATEWAY_SERVICE_PORT ?? 3009);
  const PORT = Number.isInteger(configuredPort) && configuredPort > 0 ? configuredPort : 3009;

  const app = await NestFactory.create(GatewayModule);

  const message = { statusCode: 429, message: 'Muitas requisições. Tente novamente em 1 minuto.' };

  app.use(
    ['/auth/login', '/accounts', '/auth/forgot-password', '/auth/reset-password'],
    rateLimit({ windowMs: 60 * 1000, limit: 10, message }),
  );

  app.use(rateLimit({ windowMs: 60 * 1000, limit: 300, message }));

  configureApp(app);
  configureSwagger(app);

  await app.listen(PORT);

  Logger.log(`gateway service running on ${PORT}`);
}
await bootstrap();
