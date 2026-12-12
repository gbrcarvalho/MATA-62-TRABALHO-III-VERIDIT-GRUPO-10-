import { INestApplication } from '@nestjs/common';

export function configureApp(app: INestApplication): void {
  app.enableCors({
    origin: process.env.FRONTEND_URL ?? 'http://localhost:3000',
    allowedHeaders: ['Content-Type', 'Authorization'],
  });
}
