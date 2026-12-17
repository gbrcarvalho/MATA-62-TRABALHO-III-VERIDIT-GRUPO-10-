import { Module } from '@nestjs/common';
import { GatewayController } from './gateway.controller.js';
import { AuthController } from './auth/auth.controller.js';
import { RecordsController } from './records/records.controller.js';
import { CreditsController } from './credits/credits.controller.js';
import { CreditsWebhookController } from './credits/credits-webhook.controller.js';
import { CaptureController } from './capture/capture.controller.js';
import { CaptureStreamProxy } from './capture/capture-stream.proxy.js';
import { HttpModule } from '@nestjs/axios';
import { APP_FILTER } from '@nestjs/core';
import { GatewayExceptionFilter } from './gateway-exception.filter.js';
import { JwtModule } from '@nestjs/jwt';
import { AuthGuard } from './auth/auth.guard.js';
import { LogoutService } from '../application/logout.service.js';
import { RevokedTokenRepository, TokenVerificator } from '../domain/outbound-ports.js';
import { TokenVerificatorService } from './token-verificator.service.js';
import { InMemoryTokenRepository } from './in-memory-token-repository.js';

const jwtSecret = process.env.JWT_SECRET;

if (!jwtSecret || jwtSecret.length < 32) {
  throw new Error('JWT_SECRET ausente ou fraco (mín. 32 caracteres)');
}

const configuredHttpTimeout = Number(process.env.HTTP_TIMEOUT_MS ?? 5000);
const httpTimeout =
  Number.isFinite(configuredHttpTimeout) && configuredHttpTimeout > 0
    ? configuredHttpTimeout
    : 5000;

@Module({
  imports: [
    HttpModule.register({ timeout: httpTimeout }),
    JwtModule.register({
      secret: jwtSecret,
      signOptions: { expiresIn: '1h' },
    }),
  ],
  controllers: [
    GatewayController,
    AuthController,
    RecordsController,
    CreditsController,
    CreditsWebhookController,
    CaptureController,
  ],
  providers: [
    { provide: APP_FILTER, useClass: GatewayExceptionFilter },
    { provide: TokenVerificator, useClass: TokenVerificatorService },
    { provide: RevokedTokenRepository, useClass: InMemoryTokenRepository },
    AuthGuard,
    LogoutService,
    CaptureStreamProxy,
  ],
})
export class GatewayModule {}