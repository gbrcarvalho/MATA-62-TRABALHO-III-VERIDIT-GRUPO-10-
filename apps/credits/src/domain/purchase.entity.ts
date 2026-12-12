import { BillingData } from './billing-data.type.js';

export enum PurchaseStatus {
  PENDING = 'PENDING',
  PAID = 'PAID',
  CANCELLED = 'CANCELLED',
  EXPIRED = 'EXPIRED',
}

export type PaymentProvider = 'pix' | 'mercadopago';

export class Purchase {
  constructor(
    public readonly id: string,
    public readonly userId: string,
    public readonly packageId: string,
    public readonly billingData: BillingData,
    public status: PurchaseStatus,
    public readonly paymentProvider: PaymentProvider,
    public readonly createdAt: Date,
    public providerReference?: string,
    public paidAt?: Date,
  ) {}

  markAsPaid(paidAt: Date): void {
    this.status = PurchaseStatus.PAID;
    this.paidAt = paidAt;
  }

  isPaid(): boolean {
    return this.status === PurchaseStatus.PAID;
  }
}
