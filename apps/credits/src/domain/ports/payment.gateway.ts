import { Purchase } from '../purchase.entity.js';

export interface PixPaymentResult {
  qrCode: string;
  pixKey: string;
  externalId: string;
}

export interface MercadoPagoResult {
  checkoutUrl: string;
  externalId: string;
}

export abstract class PaymentGateway {
  abstract initiatePixPayment(purchase: Purchase, amount: number): Promise<PixPaymentResult>;
  abstract initiateMercadoPagoCheckout(purchase: Purchase, amount: number): Promise<MercadoPagoResult>;
}
