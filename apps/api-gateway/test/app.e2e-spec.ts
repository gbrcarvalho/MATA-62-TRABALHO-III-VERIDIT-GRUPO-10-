import { INestApplication } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { Test } from '@nestjs/testing';
import nock from 'nock';
import request from 'supertest';
import { configureApp } from '../src/app.config.js';
import { GatewayModule } from '../src/infra/gateway.module.js';

const accountsUrl = 'http://localhost:3001';
const recordsUrl = 'http://localhost:3002';
const creditsUrl = 'http://localhost:3003';
const captureUrl = 'http://localhost:3005';

let app: INestApplication;
let jwt: JwtService;

beforeAll(async () => {
  const module = await Test.createTestingModule({ imports: [GatewayModule] }).compile();
  jwt = module.get(JwtService);
  app = module.createNestApplication();
  configureApp(app);
  await app.init();
});

afterEach(() => nock.cleanAll());
afterAll(async () => {
  await app.close();
});

function signToken(overrides: Partial<{ sub: string; jti: string }> = {}) {
  return jwt.sign({
    sub: overrides.sub ?? 'user-1',
    name: 'Maria Silva',
    email: 'user@example.com',
    type: 0,
    jti: overrides.jti ?? 'token-id',
  });
}

describe('API Gateway (e2e)', () => {
  it('GET /health', async () => {
    await request(app.getHttpServer()).get('/health').expect(200, { health: 'ok' });
  });

  it('POST /auth/login proxies to accounts', async () => {
    const body = { email: 'joao@example.com', password: '000000' };
    const destiny = nock(accountsUrl)
      .post('/auth/login', body)
      .reply(200, {
        accessToken: 'accounts-token',
        accountResponseDto: { id: 'user-1', email: body.email },
      });

    const res = await request(app.getHttpServer()).post('/auth/login').send(body).expect(200);

    expect(res.body.accessToken).toBe('accounts-token');
    expect(destiny.isDone()).toBe(true);
  });

  it('POST /accounts proxies to accounts', async () => {
    const body = { name: 'João', email: 'joao@example.com', password: '000000' };
    const destiny = nock(accountsUrl).post('/accounts', body).reply(201, { id: 'user-1' });

    const res = await request(app.getHttpServer()).post('/accounts').send(body).expect(201);

    expect(res.body).toEqual({ id: 'user-1' });
    expect(destiny.isDone()).toBe(true);
  });

  it('POST /auth/forgot-password proxies to accounts and returns 202', async () => {
    const body = { email: 'joao@example.com' };
    const destiny = nock(accountsUrl)
      .post('/auth/forgot-password', body)
      .reply(202, { message: 'Se o e-mail existir, enviaremos as instruções.' });

    const res = await request(app.getHttpServer())
      .post('/auth/forgot-password')
      .send(body)
      .expect(202);

    expect(res.body).toEqual({ message: 'Se o e-mail existir, enviaremos as instruções.' });
    expect(destiny.isDone()).toBe(true);
  });

  it('POST /auth/reset-password proxies to accounts and returns 200', async () => {
    const body = { token: 'reset-token', password: 'Nova-senha1!' };
    const destiny = nock(accountsUrl)
      .post('/auth/reset-password', body)
      .reply(200, { message: 'Senha alterada.' });

    await request(app.getHttpServer()).post('/auth/reset-password').send(body).expect(200);

    expect(destiny.isDone()).toBe(true);
  });

  it('POST /auth/reset-password preserves the accounts error status', async () => {
    const body = { token: 'expired-token', password: 'Nova-senha1!' };
    nock(accountsUrl).post('/auth/reset-password', body).reply(400, { message: 'Token inválido' });

    const res = await request(app.getHttpServer())
      .post('/auth/reset-password')
      .send(body)
      .expect(400);

    expect(res.body.message).toBe('Token inválido');
  });

  it('POST /auth/reset-password preserves the weak password error status', async () => {
    const body = { token: 'reset-token', password: 'fraca' };
    nock(accountsUrl).post('/auth/reset-password', body).reply(422, { message: ['senha fraca'] });

    await request(app.getHttpServer()).post('/auth/reset-password').send(body).expect(422);
  });

  it('POST /auth/logout revokes the token', async () => {
    const token = signToken({ jti: 'logout-token' });

    await request(app.getHttpServer())
      .post('/auth/logout')
      .set('Authorization', `Bearer ${token}`)
      .expect(200);

    await request(app.getHttpServer())
      .post('/auth/logout')
      .set('Authorization', `Bearer ${token}`)
      .expect(401);
  });

  it('GET /records requires a token', async () => {
    await request(app.getHttpServer()).get('/records?page=1').expect(401);
  });

  it('GET /records proxies the list and injects X-User-Id', async () => {
    const destiny = nock(recordsUrl)
      .get('/records')
      .query({ page: '1', pageSize: '10' })
      .matchHeader('x-user-id', 'user-1')
      .reply(200, { items: [], page: 1, pageSize: 10, total: 0 });

    const res = await request(app.getHttpServer())
      .get('/records?page=1&pageSize=10')
      .set('Authorization', `Bearer ${signToken()}`)
      .set('X-User-Id', 'attacker')
      .expect(200);

    expect(res.body).toEqual({ items: [], page: 1, pageSize: 10, total: 0 });
    expect(destiny.isDone()).toBe(true);
  });

  it('GET /records/:recordId proxies the detail', async () => {
    const destiny = nock(recordsUrl)
      .get('/records/record-0000')
      .matchHeader('x-user-id', 'user-1')
      .reply(200, { recordId: 'record-0000' });

    const res = await request(app.getHttpServer())
      .get('/records/record-0000')
      .set('Authorization', `Bearer ${signToken()}`)
      .expect(200);

    expect(res.body).toEqual({ recordId: 'record-0000' });
    expect(destiny.isDone()).toBe(true);
  });

  it('GET /credits/balance requires a token', async () => {
    await request(app.getHttpServer()).get('/credits/balance').expect(401);
  });

  it('GET /credits/balance proxies and injects X-User-Id', async () => {
    const destiny = nock(creditsUrl)
      .get('/credits/balance')
      .matchHeader('x-user-id', 'user-1')
      .reply(200, { available: 10, reserved: 0 });

    const res = await request(app.getHttpServer())
      .get('/credits/balance')
      .set('Authorization', `Bearer ${signToken()}`)
      .set('X-User-Id', 'attacker')
      .expect(200);

    expect(res.body).toEqual({ available: 10, reserved: 0 });
    expect(destiny.isDone()).toBe(true);
  });

  it('POST /credits/reservations/:id/commit proxies and returns 200', async () => {
    const destiny = nock(creditsUrl)
      .post('/credits/reservations/res-1/commit')
      .matchHeader('x-user-id', 'user-1')
      .reply(200, { status: 'COMMITTED' });

    await request(app.getHttpServer())
      .post('/credits/reservations/res-1/commit')
      .set('Authorization', `Bearer ${signToken()}`)
      .expect(200);

    expect(destiny.isDone()).toBe(true);
  });

  it('POST /credits/webhooks/payment is public and forwards the body', async () => {
    const body = { providerReference: 'pay-1', status: 'APPROVED' };
    const destiny = nock(creditsUrl)
      .post('/credits/webhooks/payment', body)
      .reply(200, { status: 'confirmed' });

    const res = await request(app.getHttpServer())
      .post('/credits/webhooks/payment')
      .send(body)
      .expect(200);

    expect(res.body).toEqual({ status: 'confirmed' });
    expect(destiny.isDone()).toBe(true);
  });

  it('POST /captures requires a token', async () => {
    await request(app.getHttpServer()).post('/captures').send({ url: 'https://example.com' }).expect(401);
  });

  it('POST /captures injects user headers and drops client-sent identity', async () => {
    const destiny = nock(captureUrl)
      .post('/captures', { url: 'https://example.com', type: 'SCREENSHOT' })
      .matchHeader('x-user-id', 'user-1')
      .matchHeader('x-user-email', 'user@example.com')
      .matchHeader('x-user-name', 'Maria Silva')
      .reply(201, { captureId: 'capture-1', status: 'COMPLETED' });

    const res = await request(app.getHttpServer())
      .post('/captures')
      .set('Authorization', `Bearer ${signToken()}`)
      .set('X-User-Id', 'attacker')
      .set('X-User-Email', 'attacker@example.com')
      .set('X-User-Name', 'Attacker')
      .send({ url: 'https://example.com', type: 'SCREENSHOT' })
      .expect(201);

    expect(res.body).toEqual({ captureId: 'capture-1', status: 'COMPLETED' });
    expect(destiny.isDone()).toBe(true);
  });

  it('POST /captures/:id/complete preserves the 409 status from the capture service', async () => {
    nock(captureUrl)
      .post('/captures/capture-1/complete')
      .matchHeader('x-user-id', 'user-1')
      .reply(409, { message: 'Captura interrompida' });

    await request(app.getHttpServer())
      .post('/captures/capture-1/complete')
      .set('Authorization', `Bearer ${signToken()}`)
      .expect(409);
  });

  it('GET /captures/:id proxies the detail', async () => {
    const destiny = nock(captureUrl)
      .get('/captures/capture-1')
      .matchHeader('x-user-id', 'user-1')
      .reply(200, { captureId: 'capture-1' });

    await request(app.getHttpServer())
      .get('/captures/capture-1')
      .set('Authorization', `Bearer ${signToken()}`)
      .expect(200);

    expect(destiny.isDone()).toBe(true);
  });

  it('responds to CORS preflight from the frontend', async () => {
    const res = await request(app.getHttpServer())
      .options('/auth/login')
      .set('Origin', 'http://localhost:3000')
      .set('Access-Control-Request-Method', 'POST')
      .set('Access-Control-Request-Headers', 'Authorization, Content-Type')
      .expect(204);

    expect(res.headers['access-control-allow-origin']).toBe('http://localhost:3000');
  });
});
