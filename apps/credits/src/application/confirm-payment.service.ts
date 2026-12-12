import { Injectable, Logger } from '@nestjs/common';
import { buildPurchaseConfirmationMessage } from '@veridit/contracts';
import { EmailQueuePublisher } from '@veridit/messaging';
import { PurchaseRepository } from '../domain/ports/purchase.repository.js';
import { CreditPackageRepository } from '../domain/ports/credit-package.repository.js';
import { CreditBalanceRepository } from '../domain/ports/credit-balance.repository.js';
import { PurchaseNotFound } from '../domain/errors.js';

@Injectable()
export class ConfirmPaymentService {
  private readonly logger = new Logger(ConfirmPaymentService.name);

  constructor(
    private readonly purchases: PurchaseRepository,
    private readonly packages: CreditPackageRepository,
    private readonly balances: CreditBalanceRepository,
    private readonly emailQueue: EmailQueuePublisher,
  ) {}

  async execute(externalId: string): Promise<void> {
    const purchase = await this.purchases.findByProviderReference(externalId);
    if (!purchase) throw new PurchaseNotFound(externalId);

    if (purchase.isPaid()) return; // idempotência

    const pkg = await this.packages.findById(purchase.packageId);
    if (!pkg) throw new PurchaseNotFound(purchase.packageId);

    const balance = await this.balances.findOrCreate(purchase.userId);
    balance.credit(pkg.creditAmount);

    purchase.markAsPaid(new Date());

    await this.purchases.save(purchase);
    await this.balances.save(balance);

    try {
      await this.emailQueue.publish(
        buildPurchaseConfirmationMessage({
          name: purchase.billingData.fullName,
          email: purchase.billingData.email,
          packageName: pkg.name,
          creditAmount: pkg.creditAmount,
          purchaseId: purchase.id,
        }),
      );
    } catch (error) {
      // O pagamento já foi confirmado e creditado; o e-mail não pode desfazê-lo.
      this.logger.warn(
        `Falha ao publicar e-mail da compra ${purchase.id}: ${describeError(error)}`,
      );
    }
  }
}

function describeError(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}
