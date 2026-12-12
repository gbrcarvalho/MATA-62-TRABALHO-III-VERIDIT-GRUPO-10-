process.env.RECORDS_SERVICE_PORT = '3999';
process.env.CREDITS_SERVICE_PORT = '3998';
process.env.CAPTURE_SERVICE_PORT = '3997';

import { INestApplication } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { Test } from '@nestjs/testing';
import request from 'supertest';

const { GatewayModule } = await import('../src/infra/gateway.module.js');
const { configureApp } = await import('../src/app.config.js');

let app: INestApplication;
let jwt: JwtService;

beforeAll(async () => {
  const module = await Test.createTestingModule({ imports: [GatewayModule] }).compile();
  jwt = module.get(JwtService);
  app = module.createNestApplication();
  configureApp(app);
  await app.init();
});

afterAll(async () => {
  await app.close();
});

it('GET /records returns 503 when records is unreachable', async () => {
  const token = jwt.sign({
    sub: 'user-1',
    email: 'user@example.com',
    type: 0,
    jti: 'unreachable-token',
  });

  const res = await request(app.getHttpServer())
    .get('/records?page=1')
    .set('Authorization', `Bearer ${token}`);

  expect(res.status).toBe(503);
  expect(res.body.message).toBe('Upstream service unavailable');
});

it('GET /credits/balance returns 503 when credits is unreachable', async () => {
  const token = jwt.sign({
    sub: 'user-1',
    name: 'Maria Silva',
    email: 'user@example.com',
    type: 0,
    jti: 'credits-unreachable-token',
  });

  const res = await request(app.getHttpServer())
    .get('/credits/balance')
    .set('Authorization', `Bearer ${token}`);

  expect(res.status).toBe(503);
  expect(res.body.message).toBe('Upstream service unavailable');
});

it('GET /captures/:id returns 503 when capture is unreachable', async () => {
  const token = jwt.sign({
    sub: 'user-1',
    name: 'Maria Silva',
    email: 'user@example.com',
    type: 0,
    jti: 'capture-unreachable-token',
  });

  const res = await request(app.getHttpServer())
    .get('/captures/capture-1')
    .set('Authorization', `Bearer ${token}`);

  expect(res.status).toBe(503);
  expect(res.body.message).toBe('Upstream service unavailable');
});
