import { Logger, Module } from '@nestjs/common';
import {
  EmailQueuePublisher,
  loadEmailQueueConfig,
  type EmailQueueLogger,
} from '@veridit/messaging';

// Repositories
import { CreditPackageRepository } from './domain/ports/credit-package.repository.js';
import { PurchaseRepository } from './domain/ports/purchase.repository.js';
import { CreditBalanceRepository } from './domain/ports/credit-balance.repository.js';
import { CreditReservationRepository } from './domain/ports/credit-reservation.repository.js';
import { InMemoryCreditPackageRepository } from './infra/repositories/in-memory-credit-package.repository.js';
import { InMemoryPurchaseRepository } from './infra/repositories/in-memory-purchase.repository.js';
import { InMemoryCreditBalanceRepository } from './infra/repositories/in-memory-credit-balance.repository.js';
import { InMemoryCreditReservationRepository } from './infra/repositories/in-memory-credit-reservation.repository.js';

// Gateway
import { PaymentGateway } from './domain/ports/payment.gateway.js';
import { InMemoryPaymentGateway } from './infra/gateways/in-memory-payment.gateway.js';

// Queue
import { createEmailQueuePublisher } from './infra/queue/email-queue.provider.js';
import { EmailQueueLifecycle } from './infra/queue/email-queue.lifecycle.js';

// Services
import { ListPackagesService } from './application/list-packages.service.js';
import { CreatePurchaseService } from './application/create-purchase.service.js';
import { ConfirmPaymentService } from './application/confirm-payment.service.js';
import { GetBalanceService } from './application/get-balance.service.js';
import { ListPurchasesService } from './application/list-purchases.service.js';
import { ReserveCreditService } from './application/reserve-credit.service.js';
import { CommitReservationService } from './application/commit-reservation.service.js';
import { ReleaseReservationService } from './application/release-reservation.service.js';
import { ExpireReservationsService } from './application/expire-reservations.service.js';

// Scheduler
import { ReservationExpiryScheduler } from './infra/schedulers/reservation-expiry.scheduler.js';

// Controller
import { CreditsController } from './infra/controllers/credits.controller.js';

const emailQueueConfig = loadEmailQueueConfig();
const emailQueueLogger = createEmailQueueLogger();
const emailQueuePublisherProvider = {
  provide: EmailQueuePublisher,
  useFactory: () => createEmailQueuePublisher(emailQueueConfig, emailQueueLogger),
};

@Module({
  controllers: [CreditsController],
  providers: [
    // Repositories (in-memory por padrão — trocar por Prisma na Task 14)
    { provide: CreditPackageRepository, useClass: InMemoryCreditPackageRepository },
    { provide: PurchaseRepository, useClass: InMemoryPurchaseRepository },
    { provide: CreditBalanceRepository, useClass: InMemoryCreditBalanceRepository },
    { provide: CreditReservationRepository, useClass: InMemoryCreditReservationRepository },

    // Payment gateway (in-memory por padrão — trocar por MercadoPago na Task 15)
    { provide: PaymentGateway, useClass: InMemoryPaymentGateway },

    // Email queue (provider escolhido por QUEUE_PROVIDER: memory | rabbitmq)
    emailQueuePublisherProvider,
    EmailQueueLifecycle,

    // Application services
    ListPackagesService,
    CreatePurchaseService,
    ConfirmPaymentService,
    GetBalanceService,
    ListPurchasesService,
    ReserveCreditService,
    CommitReservationService,
    ReleaseReservationService,
    ExpireReservationsService,

    // Scheduler
    ReservationExpiryScheduler,
  ],
})
export class CreditsModule {}

function createEmailQueueLogger(): EmailQueueLogger {
  const logger = new Logger('EmailQueue');

  return {
    warn: (message) => logger.warn(message),
    error: (message) => logger.error(message),
  };
}
