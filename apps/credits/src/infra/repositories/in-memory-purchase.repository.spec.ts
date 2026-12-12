import { InMemoryPurchaseRepository } from './in-memory-purchase.repository.js';
import { Purchase, PurchaseStatus } from '../../domain/purchase.entity.js';
import { BillingData } from '../../domain/billing-data.type.js';

const billing: BillingData = {
  fullName: 'João Silva',
  email: 'joao@example.com',
  phone: '11999999999',
  cpf: '12345678901',
  zipCode: '01310100',
  address: 'Av. Paulista',
  number: '1000',
  neighborhood: 'Bela Vista',
  city: 'São Paulo',
  state: 'SP',
};

function makePurchase(id: string, userId = 'user-1'): Purchase {
  return new Purchase(
    id,
    userId,
    'pkg-basic',
    billing,
    PurchaseStatus.PENDING,
    'pix',
    new Date(),
  );
}

describe('InMemoryPurchaseRepository', () => {
  let repo: InMemoryPurchaseRepository;

  beforeEach(() => {
    repo = new InMemoryPurchaseRepository();
  });

  it('save e findById retornam a mesma purchase', async () => {
    const p = makePurchase('p-1');
    await repo.save(p);
    const found = await repo.findById('p-1');
    expect(found).toBe(p);
  });

  it('findById retorna null para id inexistente', async () => {
    expect(await repo.findById('nao-existe')).toBeNull();
  });

  it('findByUserId retorna apenas purchases do usuário', async () => {
    await repo.save(makePurchase('p-1', 'user-1'));
    await repo.save(makePurchase('p-2', 'user-2'));
    await repo.save(makePurchase('p-3', 'user-1'));

    const result = await repo.findByUserId('user-1');
    expect(result).toHaveLength(2);
    result.forEach((p) => expect(p.userId).toBe('user-1'));
  });

  it('findByUserId retorna lista ordenada por createdAt desc', async () => {
    const old = new Purchase('p-old', 'user-1', 'pkg-basic', billing, PurchaseStatus.PENDING, 'pix', new Date('2024-01-01'));
    const recent = new Purchase('p-new', 'user-1', 'pkg-basic', billing, PurchaseStatus.PENDING, 'pix', new Date('2024-06-01'));
    await repo.save(old);
    await repo.save(recent);

    const result = await repo.findByUserId('user-1');
    expect(result[0].id).toBe('p-new');
    expect(result[1].id).toBe('p-old');
  });

  it('findByProviderReference retorna a purchase correta', async () => {
    const p = makePurchase('p-1');
    p.providerReference = 'ext-ref-123';
    await repo.save(p);

    const found = await repo.findByProviderReference('ext-ref-123');
    expect(found).toBe(p);
  });

  it('findByProviderReference retorna null para ref inexistente', async () => {
    expect(await repo.findByProviderReference('nao-existe')).toBeNull();
  });
});
