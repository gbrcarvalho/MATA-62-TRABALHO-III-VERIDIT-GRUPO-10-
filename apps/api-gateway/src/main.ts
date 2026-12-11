import { Logger } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { configureApp } from './app.config.js';
import { GatewayModule } from './infra/gateway.module.js';
import rateLimit from 'express-rate-limit';

async function bootstrap() {
  const configuredPort = Number(process.env.API_GATEWAY_SERVICE_PORT ?? 3009);
  const PORT = Number.isInteger(configuredPort) && configuredPort > 0 ? configuredPort : 3009;

  const app = await NestFactory.create(GatewayModule);

  // 1. Habilita o CORS para o frontend (que está na 3000)
  app.enableCors({ origin: 'http://localhost:3000' });

  // Rate limit
  app.use(
    rateLimit({
      windowMs: 60 * 1000,
      max: 10,
      message: { statusCode: 429, message: 'Muitas requisições. Tente novamente em 1 minuto.' }
    })
  );

  configureApp(app);

  await app.listen(PORT);

  Logger.log(`gateway service running on ${PORT}`);
}
await bootstrap();
