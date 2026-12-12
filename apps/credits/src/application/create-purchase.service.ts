import { Injectable } from '@nestjs/common';
import { v4 as uuidv4 } from 'uuid';
import { CreditPackageRepository } from '../domain/ports/credit-package.repository.js';
import { PurchaseRepository } from '../domain/ports/purchase.repository.js';
import { PaymentGateway } from '../domain/ports/payment.gateway.js';
import { Purchase, PurchaseStatus, PaymentProvider } from '../domain/purchase.entity.js';
import { BillingData } from '../domain/billing-data.type.js';
import { PackageNotFound } from '../domain/errors.js';

export interface CreatePurchaseResult {
  purchase: Purchase;
  checkoutUrl?: string;
  qrCode?: string;
  pixKey?: string;
}

@Injectable()
export class CreatePurchaseService {
  constructor(
    private readonly packages: CreditPackageRepository,
    private readonly purchases: PurchaseRepository,
    private readonly paymentGateway: PaymentGateway,
  ) {}

  async execute(
    userId: string,
    packageId: string,
    billingData: BillingData,
    paymentProvider: PaymentProvider,
  ): Promise<CreatePurchaseResult> {
    const pkg = await this.packages.findById(packageId);
    if (!pkg) throw new PackageNotFound(packageId);

    const purchase = new Purchase(
      uuidv4(),
      userId,
      packageId,
      billingData,
      PurchaseStatus.PENDING,
      paymentProvider,
      new Date(),
    );

    await this.purchases.save(purchase);

    const amount = pkg.totalPrice();

    if (paymentProvider === 'pix') {
      const result = await this.paymentGateway.initiatePixPayment(purchase, amount);
      purchase.providerReference = result.externalId;
      await this.purchases.save(purchase);
      return { purchase, qrCode: result.qrCode, pixKey: result.pixKey };
    }

    const result = await this.paymentGateway.initiateMercadoPagoCheckout(purchase, amount);
    purchase.providerReference = result.externalId;
    await this.purchases.save(purchase);
    return { purchase, checkoutUrl: result.checkoutUrl };
  }
}
