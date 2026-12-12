import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { JwtService } from '@nestjs/jwt';
import { GatewayModule } from './gateway.module.js';
import request from 'supertest';
import nock from 'nock';

let app: INestApplication;
let jwt: JwtService;

beforeAll(async () => {
  const module = await Test.createTestingModule({ imports: [GatewayModule] }).compile();
  jwt = module.get(JwtService);
  app = module.createNestApplication();
  await app.init();
});

afterEach(() => nock.cleanAll());
afterAll(() => app.close());

it('should return ok when GET /health', async () => {
  const res = await request(app.getHttpServer()).get('/health').expect(200, {
    health: 'ok',
  }); // isso é um DTO, tratar como tal, criando um arquivo para ele

  expect(res.status).toBe(200);
  expect(res.body).toEqual({
    health: 'ok',
  });
});

it('should -> host:gateway_port/auth/login to host:users_port/user/login', async () => {
  const destiny = nock('http://localhost:3001/').post('/auth/login', {}).reply(200, {});

  await request(app.getHttpServer()).post('/auth/login').send({}).expect(200, {});

  expect(destiny.isDone()).toBe(true);
});

it('should -> host:gateway_port/auth/login to host:users_port/user/login with error', async () => {
  const destiny = nock('http://localhost:3001/')
    .post('/auth/login', {})
    .reply(401, { statusCode: 401, message: 'Unauthorized' });

  const res = await request(app.getHttpServer()).post('/auth/login').send({});

  expect(res.status).toBe(401);
  expect(destiny.isDone()).toBe(true);
});

it('should -> host:gateway_port/auth/register to host:users_port/user/register', async () => {
  const destiny = nock('http://localhost:3001/')
    .post('/accounts', {})
    .reply(201, { id: '1', email: 'a@b.co' });

  await request(app.getHttpServer())
    .post('/accounts')
    .send({})
    .expect(201, { id: '1', email: 'a@b.co' });

  expect(destiny.isDone()).toBe(true);
});

it('should propagate registration errors from the users service', async () => {
  const destiny = nock('http://localhost:3001/')
    .post('/accounts', {})
    .reply(409, { statusCode: 409, message: 'Email already in use!' });

  const res = await request(app.getHttpServer()).post('/accounts').send({});

  expect(res.status).toBe(409);
  expect(res.body.message).toBe('Email already in use!');
  expect(destiny.isDone()).toBe(true);
});

// it('should -> host:gateway_port/auth/forgot-password to host:users_port/user/forgot-password', async () => {
//   const message = 'If the email exists, a reset link has been sent.';
//   const destiny = nock('http://localhost:4002/')
//     .post('/user/forgot-password', { email: 'a@b.co' })
//     .reply(202, { message });
//
//   await request(app.getHttpServer())
//     .post('/auth/forgot-password')
//     .send({ email: 'a@b.co' })
//     .expect(202, { message });
//
//   expect(destiny.isDone()).toBe(true);
// });

// it('should propagate forgot-password validation errors', async () => {
//   const destiny = nock('http://localhost:4002/')
//     .post('/user/forgot-password', { email: 'abc' })
//     .reply(400, {
//       statusCode: 400,
//       message: ['email must be an email'],
//     });
//
//   const res = await request(app.getHttpServer())
//     .post('/auth/forgot-password')
//     .send({ email: 'abc' });
//
//   expect(res.status).toBe(400);
//   expect(res.body.message).toEqual(['email must be an email']);
//   expect(destiny.isDone()).toBe(true);
// });
//
// it('should -> host:gateway_port/auth/reset-password to host:users_port/user/reset-password', async () => {
//   const body = { token: 'reset-token', password: 'NewStr0ng!Pass' };
//   const destiny = nock('http://localhost:4002/')
//     .post('/user/reset-password', body)
//     .reply(200, { message: 'Password updated successfully.' });
//
//   await request(app.getHttpServer())
//     .post('/auth/reset-password')
//     .send(body)
//     .expect(200, { message: 'Password updated successfully.' });
//
//   expect(destiny.isDone()).toBe(true);
// });
//
// it('should propagate invalid reset token errors from the users service', async () => {
//   const body = { token: 'invalid', password: 'NewStr0ng!Pass' };
//   const destiny = nock('http://localhost:4002/')
//     .post('/user/reset-password', body)
//     .reply(400, {
//       statusCode: 400,
//       message: 'Invalid or expired password reset token',
//     });
//
//   const res = await request(app.getHttpServer())
//     .post('/auth/reset-password')
//     .send(body);
//
//   expect(res.status).toBe(400);
//   expect(res.body.message).toBe('Invalid or expired password reset token');
//   expect(destiny.isDone()).toBe(true);
// });
//
// it('should propagate weak password errors on reset', async () => {
//   const body = { token: 'reset-token', password: 'weak' };
//   const destiny = nock('http://localhost:4002/')
//     .post('/user/reset-password', body)
//     .reply(422, {
//       statusCode: 422,
//       message: ['Password must be at least 8 characters long'],
//     });
//
//   const res = await request(app.getHttpServer())
//     .post('/auth/reset-password')
//     .send(body);
//
//   expect(res.status).toBe(422);
//   expect(res.body.message).toEqual(['Password must be at least 8 characters long']);
//   expect(destiny.isDone()).toBe(true);
// });

describe('records proxy', () => {
  const signToken = () =>
    jwt.sign({
      sub: 'user-1',
      email: 'user@email.com',
      type: 0,
      jti: 'records-token-id',
    });

  it('should proxy the list, forward query params and inject X-User-Id', async () => {
    const destiny = nock('http://localhost:3002')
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

  it('should proxy the record detail', async () => {
    const destiny = nock('http://localhost:3002')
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

  it('should propagate not found errors from the records service', async () => {
    const destiny = nock('http://localhost:3002')
      .get('/records/missing')
      .matchHeader('x-user-id', 'user-1')
      .reply(404, { statusCode: 404, message: 'Não Encontrado' });

    const res = await request(app.getHttpServer())
      .get('/records/missing')
      .set('Authorization', `Bearer ${signToken()}`);

    expect(res.status).toBe(404);
    expect(res.body.message).toBe('Não Encontrado');
    expect(destiny.isDone()).toBe(true);
  });

  it('should return 401 without a token', async () => {
    await request(app.getHttpServer()).get('/records?page=1').expect(401);
  });
});

describe('POST /auth/logout', () => {
  const signToken = () => jwt.sign({ sub: '1', email: 'user@email.com', type: 0, jti: 'token-id' });

  it('should revoke the token and reject it on the next request', async () => {
    const token = signToken();

    await request(app.getHttpServer())
      .post('/auth/logout')
      .set('Authorization', `Bearer ${token}`)
      .expect(200);

    await request(app.getHttpServer())
      .post('/auth/logout')
      .set('Authorization', `Bearer ${token}`)
      .expect(401);
  });

  it('should return 401 when authorization header is missing', async () => {
    await request(app.getHttpServer()).post('/auth/logout').expect(401);
  });

  it('should return 401 when token is invalid', async () => {
    await request(app.getHttpServer())
      .post('/auth/logout')
      .set('Authorization', 'Bearer invalid-token')
      .expect(401);
  });
});
