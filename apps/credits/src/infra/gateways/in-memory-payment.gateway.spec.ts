import { InMemoryPaymentGateway } from './in-memory-payment.gateway.js';
import { Purchase, PurchaseStatus } from '../../domain/purchase.entity.js';
import { BillingData } from '../../domain/billing-data.type.js';

const billing: BillingData = {
  fullName: 'João Silva', email: 'joao@example.com', phone: '11999999999',
  cpf: '12345678901', zipCode: '01310100', address: 'Av. Paulista',
  number: '1000', neighborhood: 'Bela Vista', city: 'São Paulo', state: 'SP',
};

const purchase = new Purchase('p-1', 'user-1', 'pkg-basic', billing, PurchaseStatus.PENDING, 'pix', new Date());

describe('InMemoryPaymentGateway', () => {
  let gateway: InMemoryPaymentGateway;

  beforeEach(() => {
    gateway = new InMemoryPaymentGateway();
  });

  it('initiatePixPayment retorna qrCode, pixKey e externalId', async () => {
    const result = await gateway.initiatePixPayment(purchase, 5000);
    expect(result.qrCode).toBeDefined();
    expect(result.pixKey).toBeDefined();
    expect(result.externalId).toMatch(/^pix-/);
  });

  it('initiateMercadoPagoCheckout retorna checkoutUrl e externalId', async () => {
    const result = await gateway.initiateMercadoPagoCheckout(purchase, 5000);
    expect(result.checkoutUrl).toMatch(/mercadopago/);
    expect(result.externalId).toMatch(/^mp-/);
  });

  it('simulateWebhook marca o pagamento como pago', async () => {
    const result = await gateway.initiatePixPayment(purchase, 5000);
    expect(gateway.isPaid(result.externalId)).toBe(false);
    gateway.simulateWebhook(result.externalId);
    expect(gateway.isPaid(result.externalId)).toBe(true);
  });
});
