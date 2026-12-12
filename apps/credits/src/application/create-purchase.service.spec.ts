import { CreatePurchaseService } from './create-purchase.service.js';
import { InMemoryCreditPackageRepository } from '../infra/repositories/in-memory-credit-package.repository.js';
import { InMemoryPurchaseRepository } from '../infra/repositories/in-memory-purchase.repository.js';
import { InMemoryPaymentGateway } from '../infra/gateways/in-memory-payment.gateway.js';
import { PackageNotFound } from '../domain/errors.js';
import { PurchaseStatus } from '../domain/purchase.entity.js';
import { BillingData } from '../domain/billing-data.type.js';

const billing: BillingData = {
  fullName: 'João Silva', email: 'joao@example.com', phone: '11999999999',
  cpf: '12345678901', zipCode: '01310100', address: 'Av. Paulista',
  number: '1000', neighborhood: 'Bela Vista', city: 'São Paulo', state: 'SP',
};

describe('CreatePurchaseService', () => {
  let service: CreatePurchaseService;
  let purchaseRepo: InMemoryPurchaseRepository;

  beforeEach(() => {
    purchaseRepo = new InMemoryPurchaseRepository();
    service = new CreatePurchaseService(
      new InMemoryCreditPackageRepository(),
      purchaseRepo,
      new InMemoryPaymentGateway(),
    );
  });

  it('cria purchase com status PENDING e retorna qrCode para Pix', async () => {
    const result = await service.execute('user-1', 'pkg-basic', billing, 'pix');
    expect(result.purchase.status).toBe(PurchaseStatus.PENDING);
    expect(result.qrCode).toBeDefined();
    expect(result.pixKey).toBeDefined();
    expect(result.checkoutUrl).toBeUndefined();
  });

  it('cria purchase e retorna checkoutUrl para Mercado Pago', async () => {
    const result = await service.execute('user-1', 'pkg-basic', billing, 'mercadopago');
    expect(result.purchase.status).toBe(PurchaseStatus.PENDING);
    expect(result.checkoutUrl).toBeDefined();
    expect(result.qrCode).toBeUndefined();
  });

  it('persiste a purchase no repositório com providerReference preenchido', async () => {
    const result = await service.execute('user-1', 'pkg-basic', billing, 'pix');
    const saved = await purchaseRepo.findById(result.purchase.id);
    expect(saved).not.toBeNull();
    expect(saved!.providerReference).toBeDefined();
  });

  it('lança PackageNotFound para packageId inexistente', async () => {
    await expect(
      service.execute('user-1', 'nao-existe', billing, 'pix'),
    ).rejects.toThrow(PackageNotFound);
  });
});
