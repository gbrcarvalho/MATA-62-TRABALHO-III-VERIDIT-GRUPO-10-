import { Logger, Module, ValidationPipe, type Provider } from '@nestjs/common';
import { APP_FILTER, APP_PIPE } from '@nestjs/core';
import { JwtModule } from '@nestjs/jwt';
import {
  EmailQueuePublisher,
  InMemoryEmailQueuePublisher,
  RabbitMqEmailQueuePublisher,
  loadEmailQueueConfig,
  type EmailQueueConfig,
  type EmailQueueLogger,
} from '@veridit/messaging';
import { CreateAccountService } from '../application/create-account.service.js';
import { LoginService } from '../application/login.service.js';
import { RequestPasswordResetService } from '../application/request-password-reset.service.js';
import { ResetPasswordService } from '../application/reset-password.service.js';
import {
  AccountRepository,
  PasswordHasher,
  PasswordResetNotifier,
  PasswordResetTokenGenerator,
  PasswordResetTokenRepository,
  TokenGenerator,
} from '../domain/outbound-ports.js';
import { AccountController } from './account/account.controller.js';
import { JsonAccountRepository } from './account/json-account.repository.js';
import { AuthController } from './auth/auth.controller.js';
import { JwtTokenGeneratorService } from './auth/jwt-token-generator.service.js';
import { JWT_CONFIG, loadJwtConfig } from './auth/jwt.config.js';
import { AccountsExceptionFilter } from './filters/accounts-exception.filter.js';
import { BrevoPasswordResetNotifier } from './password-reset/brevo-password-reset-notifier.service.js';
import { ConsolePasswordResetNotifier } from './password-reset/console-password-reset-notifier.service.js';
import { CryptoPasswordResetTokenGenerator } from './password-reset/crypto-password-reset-token-generator.service.js';
import { EmailQueueLifecycle } from './password-reset/email-queue.lifecycle.js';
import { InMemoryPasswordResetTokenRepository } from './password-reset/in-memory-password-reset-token.repository.js';
import { MAIL_CONFIG, loadMailConfig } from './password-reset/mail.config.js';
import { PasswordResetController } from './password-reset/password-reset.controller.js';
import { QueuePasswordResetNotifier } from './password-reset/queue-password-reset-notifier.service.js';
import { BcryptPasswordHasher } from './security/bcrypt-password-hasher.service.js';

const jwtConfig = loadJwtConfig();
const mailConfig = loadMailConfig();
const queueConfig = mailConfig.provider === 'queue' ? loadEmailQueueConfig() : undefined;

const passwordResetNotifierProvider: Provider = {
  provide: PasswordResetNotifier,
  useClass:
    mailConfig.provider === 'brevo'
      ? BrevoPasswordResetNotifier
      : mailConfig.provider === 'queue'
        ? QueuePasswordResetNotifier
        : ConsolePasswordResetNotifier,
};

const emailQueueProviders = queueConfig ? buildEmailQueueProviders(queueConfig) : [];

@Module({
  imports: [
    JwtModule.register({
      secret: jwtConfig.secret,
      signOptions: { algorithm: 'HS256', expiresIn: jwtConfig.expiresInSeconds },
    }),
  ],
  controllers: [AccountController, AuthController, PasswordResetController],
  providers: [
    CreateAccountService,
    LoginService,
    RequestPasswordResetService,
    ResetPasswordService,
    {
      provide: APP_PIPE,
      useValue: new ValidationPipe({ whitelist: true, transform: true }),
    },
    { provide: APP_FILTER, useClass: AccountsExceptionFilter },
    { provide: AccountRepository, useClass: JsonAccountRepository },
    { provide: PasswordHasher, useClass: BcryptPasswordHasher },
    { provide: TokenGenerator, useClass: JwtTokenGeneratorService },
    { provide: JWT_CONFIG, useValue: jwtConfig },
    { provide: MAIL_CONFIG, useValue: mailConfig },
    { provide: PasswordResetTokenRepository, useClass: InMemoryPasswordResetTokenRepository },
    { provide: PasswordResetTokenGenerator, useClass: CryptoPasswordResetTokenGenerator },
    passwordResetNotifierProvider,
    ...emailQueueProviders,
  ],
})
export class AccountsModule {}

function buildEmailQueueProviders(config: EmailQueueConfig): Provider[] {
  return [
    {
      provide: EmailQueuePublisher,
      useFactory: () => createEmailQueuePublisher(config),
    },
    EmailQueueLifecycle,
  ];
}

function createEmailQueuePublisher(config: EmailQueueConfig): EmailQueuePublisher {
  const logger = createEmailQueueLogger();

  return config.provider === 'rabbitmq'
    ? new RabbitMqEmailQueuePublisher(config, { logger })
    : new InMemoryEmailQueuePublisher(logger);
}

function createEmailQueueLogger(): EmailQueueLogger {
  const logger = new Logger('EmailQueue');

  return {
    warn: (message) => logger.warn(message),
    error: (message) => logger.error(message),
  };
}
