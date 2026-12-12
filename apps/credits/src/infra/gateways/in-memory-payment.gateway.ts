import { v4 as uuidv4 } from 'uuid';
import { PaymentGateway, PixPaymentResult, MercadoPagoResult } from '../../domain/ports/payment.gateway.js';
import { Purchase } from '../../domain/purchase.entity.js';

interface StoredPayment {
  externalId: string;
  purchaseId: string;
  amount: number;
  paid: boolean;
}

export class InMemoryPaymentGateway extends PaymentGateway {
  private readonly payments: Map<string, StoredPayment> = new Map();

  async initiatePixPayment(purchase: Purchase, amount: number): Promise<PixPaymentResult> {
    const externalId = `pix-${uuidv4()}`;
    this.payments.set(externalId, { externalId, purchaseId: purchase.id, amount, paid: false });
    return {
      qrCode: `data:image/png;base64,MOCK_QR_CODE_${externalId}`,
      pixKey: `pix-key-${externalId}@veridit.com.br`,
      externalId,
    };
  }

  async initiateMercadoPagoCheckout(purchase: Purchase, amount: number): Promise<MercadoPagoResult> {
    const externalId = `mp-${uuidv4()}`;
    this.payments.set(externalId, { externalId, purchaseId: purchase.id, amount, paid: false });
    return {
      checkoutUrl: `https://www.mercadopago.com.br/checkout/mock/${externalId}`,
      externalId,
    };
  }

  /** Usado em testes para simular a confirmação de pagamento pelo provedor. */
  simulateWebhook(externalId: string): void {
    const payment = this.payments.get(externalId);
    if (payment) payment.paid = true;
  }

  isPaid(externalId: string): boolean {
    return this.payments.get(externalId)?.paid ?? false;
  }
}
