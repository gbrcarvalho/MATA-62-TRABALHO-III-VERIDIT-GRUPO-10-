import { Logger } from '@nestjs/common';
import { EmailQueuePublisher, InMemoryEmailQueuePublisher } from '@veridit/messaging';
import { ConfirmPaymentService } from './confirm-payment.service.js';
import { InMemoryCreditPackageRepository } from '../infra/repositories/in-memory-credit-package.repository.js';
import { InMemoryPurchaseRepository } from '../infra/repositories/in-memory-purchase.repository.js';
import { InMemoryCreditBalanceRepository } from '../infra/repositories/in-memory-credit-balance.repository.js';
import { InMemoryPaymentGateway } from '../infra/gateways/in-memory-payment.gateway.js';
import { CreatePurchaseService } from './create-purchase.service.js';
import { PurchaseNotFound } from '../domain/errors.js';
import { BillingData } from '../domain/billing-data.type.js';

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

describe('ConfirmPaymentService', () => {
  let confirmService: ConfirmPaymentService;
  let createService: CreatePurchaseService;
  let packageRepo: InMemoryCreditPackageRepository;
  let purchaseRepo: InMemoryPurchaseRepository;
  let balanceRepo: InMemoryCreditBalanceRepository;
  let emailQueue: InMemoryEmailQueuePublisher;
  let gateway: InMemoryPaymentGateway;

  beforeEach(() => {
    packageRepo = new InMemoryCreditPackageRepository();
    purchaseRepo = new InMemoryPurchaseRepository();
    balanceRepo = new InMemoryCreditBalanceRepository();
    emailQueue = new InMemoryEmailQueuePublisher({ warn: vi.fn() });
    gateway = new InMemoryPaymentGateway();

    createService = new CreatePurchaseService(packageRepo, purchaseRepo, gateway);
    confirmService = new ConfirmPaymentService(purchaseRepo, packageRepo, balanceRepo, emailQueue);
  });

  it('credita saldo e marca purchase como PAID', async () => {
    const { purchase, qrCode: _ } = await createService.execute(
      'user-1',
      'pkg-basic',
      billing,
      'pix',
    );
    const externalId = purchase.providerReference!;

    await confirmService.execute(externalId);

    const updated = await purchaseRepo.findById(purchase.id);
    expect(updated!.isPaid()).toBe(true);
    expect(updated!.paidAt).toBeDefined();

    const balance = await balanceRepo.findByUserId('user-1');
    expect(balance!.available).toBe(10); // pkg-basic tem 10 créditos
  });

  it('é idempotente: segunda chamada não duplica o crédito', async () => {
    const { purchase } = await createService.execute('user-1', 'pkg-basic', billing, 'pix');
    const externalId = purchase.providerReference!;

    await confirmService.execute(externalId);
    await confirmService.execute(externalId); // segunda chamada

    const balance = await balanceRepo.findByUserId('user-1');
    expect(balance!.available).toBe(10); // não duplicou
  });

  it('publica mensagem na fila após confirmar', async () => {
    const { purchase } = await createService.execute('user-1', 'pkg-basic', billing, 'pix');
    await confirmService.execute(purchase.providerReference!);

    expect(emailQueue.published).toHaveLength(1);
    expect(emailQueue.published[0]).toMatchObject({
      name: 'João Silva',
      email: 'joao@example.com',
      subject: 'Compra confirmada — Básico',
    });
    expect(emailQueue.published[0].content).toContain('Básico');
    expect(emailQueue.published[0].content).toContain('10');
    expect(emailQueue.published[0].content).toContain(purchase.id);
  });

  it('lança PurchaseNotFound para externalId inexistente', async () => {
    await expect(confirmService.execute('nao-existe')).rejects.toThrow(PurchaseNotFound);
  });

  it('não desfaz o pagamento quando a publicação do e-mail falha', async () => {
    const warn = vi.spyOn(Logger.prototype, 'warn').mockImplementation(() => {});
    const publish = vi.fn().mockRejectedValue(new Error('broker indisponível'));
    const failingQueue: EmailQueuePublisher = {
      publish,
      close: vi.fn().mockResolvedValue(undefined),
    };
    const serviceWithFailingQueue = new ConfirmPaymentService(
      purchaseRepo,
      packageRepo,
      balanceRepo,
      failingQueue,
    );

    try {
      const { purchase } = await createService.execute('user-1', 'pkg-basic', billing, 'pix');

      await expect(
        serviceWithFailingQueue.execute(purchase.providerReference!),
      ).resolves.toBeUndefined();

      const updated = await purchaseRepo.findById(purchase.id);
      expect(updated!.isPaid()).toBe(true);

      const balance = await balanceRepo.findByUserId('user-1');
      expect(balance!.available).toBe(10);

      expect(publish).toHaveBeenCalledTimes(1);
      expect(warn).toHaveBeenCalledWith(expect.stringContaining(purchase.id));
    } finally {
      warn.mockRestore();
    }
  });
});
