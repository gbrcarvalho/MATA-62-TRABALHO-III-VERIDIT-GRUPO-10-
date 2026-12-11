process.env.RECORDS_SERVICE_PORT = '3996';
process.env.CREDITS_SERVICE_PORT = '3996';
process.env.HTTP_TIMEOUT_MS = '100';

import http from 'node:http';
import { INestApplication } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { Test } from '@nestjs/testing';
import request from 'supertest';

const { GatewayModule } = await import('../src/infra/gateway.module.js');
const { configureApp } = await import('../src/app.config.js');

let app: INestApplication;
let jwt: JwtService;
let hangingUpstream: http.Server;

beforeAll(async () => {
  hangingUpstream = http.createServer(() => {});
  await new Promise<void>((resolve) => hangingUpstream.listen(3996, resolve));

  const module = await Test.createTestingModule({ imports: [GatewayModule] }).compile();
  jwt = module.get(JwtService);
  app = module.createNestApplication();
  configureApp(app);
  await app.init();
});

afterAll(async () => {
  await app.close();
  hangingUpstream.closeAllConnections();
  await new Promise<void>((resolve) => hangingUpstream.close(() => resolve()));
});

function signToken(jti: string) {
  return jwt.sign({
    sub: 'user-1',
    name: 'Maria Silva',
    email: 'user@example.com',
    type: 0,
    jti,
  });
}

it('GET /records returns 504 when records does not answer in time', async () => {
  const res = await request(app.getHttpServer())
    .get('/records?page=1')
    .set('Authorization', `Bearer ${signToken('records-timeout-token')}`);

  expect(res.status).toBe(504);
  expect(res.body.message).toBe('Upstream service timed out');
});

it('GET /credits/balance returns 504 when credits does not answer in time', async () => {
  const res = await request(app.getHttpServer())
    .get('/credits/balance')
    .set('Authorization', `Bearer ${signToken('credits-timeout-token')}`);

  expect(res.status).toBe(504);
  expect(res.body.message).toBe('Upstream service timed out');
});
