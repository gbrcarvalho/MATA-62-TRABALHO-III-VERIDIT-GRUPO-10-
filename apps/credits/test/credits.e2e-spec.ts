import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import request from 'supertest';
import { AppModule } from '../src/app.module.js';

const billing = {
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

describe('Credits e2e', () => {
  let app: INestApplication;

  beforeAll(async () => {
    const module: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();
    app = module.createNestApplication();
    app.useGlobalPipes(new ValidationPipe({ whitelist: true, transform: true }));
    await app.init();
  });

  afterAll(() => app.close());

  // ── Pacotes ──────────────────────────────────────────────────────────────

  it('GET /credits/packages sem X-User-Id retorna 401', () => {
    return request(app.getHttpServer()).get('/credits/packages').expect(401);
  });

  it('GET /credits/packages com X-User-Id retorna 200 com 3 pacotes', () => {
    return request(app.getHttpServer())
      .get('/credits/packages')
      .set('x-user-id', 'user-1')
      .expect(200)
      .expect((res) => {
        expect(res.body).toHaveLength(3);
        const names = res.body.map((p: { name: string }) => p.name);
        expect(names).toContain('Básico');
        expect(names).toContain('Médio');
        expect(names).toContain('Premium');
      });
  });

  // ── Compra Pix ───────────────────────────────────────────────────────────

  it('POST /credits/purchases com Pix retorna 201 com qrCode e pixKey', async () => {
    const res = await request(app.getHttpServer())
      .post('/credits/purchases')
      .set('x-user-id', 'user-1')
      .send({ packageId: 'pkg-basic', paymentProvider: 'pix', billingData: billing })
      .expect(201);

    expect(res.body.id).toBeDefined();
    expect(res.body.status).toBe('PENDING');
    expect(res.body.qrCode).toBeDefined();
    expect(res.body.pixKey).toBeDefined();
    expect(res.body.checkoutUrl).toBeUndefined();
  });

  // ── Compra Mercado Pago ───────────────────────────────────────────────────

  it('POST /credits/purchases com Mercado Pago retorna 201 com checkoutUrl', async () => {
    const res = await request(app.getHttpServer())
      .post('/credits/purchases')
      .set('x-user-id', 'user-1')
      .send({ packageId: 'pkg-medium', paymentProvider: 'mercadopago', billingData: billing })
      .expect(201);

    expect(res.body.checkoutUrl).toBeDefined();
    expect(res.body.qrCode).toBeUndefined();
  });

  it('POST /credits/purchases com packageId inválido retorna 404', () => {
    return request(app.getHttpServer())
      .post('/credits/purchases')
      .set('x-user-id', 'user-1')
      .send({ packageId: 'nao-existe', paymentProvider: 'pix', billingData: billing })
      .expect(404);
  });

  it('POST /credits/purchases com campos faltando retorna 400', () => {
    return request(app.getHttpServer())
      .post('/credits/purchases')
      .set('x-user-id', 'user-1')
      .send({ packageId: 'pkg-basic', paymentProvider: 'pix' })
      .expect(400);
  });

  // ── Webhook e saldo ───────────────────────────────────────────────────────

  it('fluxo completo: compra → webhook → saldo atualizado', async () => {
    const purchaseRes = await request(app.getHttpServer())
      .post('/credits/purchases')
      .set('x-user-id', 'user-flow')
      .send({ packageId: 'pkg-basic', paymentProvider: 'pix', billingData: billing })
      .expect(201);

    const _externalId = purchaseRes.body.pixKey
      ? purchaseRes.body.pixKey.split('@')[0].replace('pix-key-', '')
      : null;

    // O externalId real está no providerReference — usamos o pixKey para extraí-lo
    // Na prática o webhook é chamado pelo provedor com o externalId
    const purchaseId = purchaseRes.body.id;

    // Busca o externalId via listagem de compras
    await request(app.getHttpServer())
      .get('/credits/purchases')
      .set('x-user-id', 'user-flow')
      .expect(200)
      .expect((res) => {
        expect(res.body[0].id).toBe(purchaseId);
        expect(res.body[0].status).toBe('PENDING');
      });

    // Precisamos do providerReference; o e2e usa a fixture diretamente
    // Para isso, chamamos o webhook com o externalId extraído do qrCode
    const qrCode: string = purchaseRes.body.qrCode;
    const extId = qrCode.replace('data:image/png;base64,MOCK_QR_CODE_', '');

    await request(app.getHttpServer())
      .post('/credits/webhooks/payment')
      .send({ externalId: extId })
      .expect(200);

    const balanceRes = await request(app.getHttpServer())
      .get('/credits/balance')
      .set('x-user-id', 'user-flow')
      .expect(200);

    expect(balanceRes.body.available).toBe(10); // pkg-basic = 10 créditos
  });

  it('GET /credits/balance sem X-User-Id retorna 401', () => {
    return request(app.getHttpServer()).get('/credits/balance').expect(401);
  });

  it('GET /credits/balance para novo usuário retorna saldo zero', () => {
    return request(app.getHttpServer())
      .get('/credits/balance')
      .set('x-user-id', 'new-user-999')
      .expect(200)
      .expect((res) => {
        expect(res.body.available).toBe(0);
        expect(res.body.reserved).toBe(0);
      });
  });

  // ── Reservas ─────────────────────────────────────────────────────────────

  it('POST /credits/reservations sem saldo retorna 422', () => {
    return request(app.getHttpServer())
      .post('/credits/reservations')
      .set('x-user-id', 'broke-user')
      .expect(422);
  });

  it('fluxo reserva → commit', async () => {
    // Credita saldo via webhook
    const purchaseRes = await request(app.getHttpServer())
      .post('/credits/purchases')
      .set('x-user-id', 'user-commit')
      .send({ packageId: 'pkg-basic', paymentProvider: 'pix', billingData: billing })
      .expect(201);

    const extId = (purchaseRes.body.qrCode as string).replace('data:image/png;base64,MOCK_QR_CODE_', '');
    await request(app.getHttpServer()).post('/credits/webhooks/payment').send({ externalId: extId }).expect(200);

    // Reserva
    const resRes = await request(app.getHttpServer())
      .post('/credits/reservations')
      .set('x-user-id', 'user-commit')
      .expect(201);

    const reservationId = resRes.body.reservationId;
    expect(reservationId).toBeDefined();

    // Saldo deve ter 1 reservado
    const balanceMid = await request(app.getHttpServer())
      .get('/credits/balance')
      .set('x-user-id', 'user-commit')
      .expect(200);
    expect(balanceMid.body.reserved).toBe(1);
    expect(balanceMid.body.available).toBe(9);

    // Commit
    await request(app.getHttpServer())
      .post(`/credits/reservations/${reservationId}/commit`)
      .set('x-user-id', 'user-commit')
      .expect(200);

    const balanceFinal = await request(app.getHttpServer())
      .get('/credits/balance')
      .set('x-user-id', 'user-commit')
      .expect(200);
    expect(balanceFinal.body.reserved).toBe(0);
    expect(balanceFinal.body.available).toBe(9);
  });

  it('fluxo reserva → release restaura saldo', async () => {
    const purchaseRes = await request(app.getHttpServer())
      .post('/credits/purchases')
      .set('x-user-id', 'user-release')
      .send({ packageId: 'pkg-basic', paymentProvider: 'pix', billingData: billing })
      .expect(201);

    const extId = (purchaseRes.body.qrCode as string).replace('data:image/png;base64,MOCK_QR_CODE_', '');
    await request(app.getHttpServer()).post('/credits/webhooks/payment').send({ externalId: extId }).expect(200);

    const resRes = await request(app.getHttpServer())
      .post('/credits/reservations')
      .set('x-user-id', 'user-release')
      .expect(201);

    const reservationId = resRes.body.reservationId;

    await request(app.getHttpServer())
      .post(`/credits/reservations/${reservationId}/release`)
      .set('x-user-id', 'user-release')
      .expect(200);

    const balance = await request(app.getHttpServer())
      .get('/credits/balance')
      .set('x-user-id', 'user-release')
      .expect(200);
    expect(balance.body.available).toBe(10);
    expect(balance.body.reserved).toBe(0);
  });

  it('commit de reserva já committed retorna 409', async () => {
    const purchaseRes = await request(app.getHttpServer())
      .post('/credits/purchases')
      .set('x-user-id', 'user-409')
      .send({ packageId: 'pkg-basic', paymentProvider: 'pix', billingData: billing })
      .expect(201);

    const extId = (purchaseRes.body.qrCode as string).replace('data:image/png;base64,MOCK_QR_CODE_', '');
    await request(app.getHttpServer()).post('/credits/webhooks/payment').send({ externalId: extId }).expect(200);

    const resRes = await request(app.getHttpServer())
      .post('/credits/reservations')
      .set('x-user-id', 'user-409')
      .expect(201);

    const reservationId = resRes.body.reservationId;

    await request(app.getHttpServer())
      .post(`/credits/reservations/${reservationId}/commit`)
      .set('x-user-id', 'user-409')
      .expect(200);

    // Segunda tentativa de commit deve retornar 409
    await request(app.getHttpServer())
      .post(`/credits/reservations/${reservationId}/commit`)
      .set('x-user-id', 'user-409')
      .expect(409);
  });
});
