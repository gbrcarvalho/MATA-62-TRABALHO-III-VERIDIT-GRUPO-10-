import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { AppModule } from '../src/app.module.js';
import { RecordStatus } from '../src/enums/record-status.enum.js';
import { DEMO_USER_ID, OTHER_USER_ID } from './support/fake-records.repository.js';

const DETAIL_FIELDS = [
  'dataType',
  'finishedAt',
  'nOfImages',
  'nOfVideos',
  'recordId',
  'startedAt',
  'status',
  'title',
  'userId',
];

describe('GET /records/:recordId (e2e) — REQ-13', () => {
  let app: INestApplication;

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleRef.createNestApplication();
    await app.init();
  });

  afterAll(async () => {
    await app.close();
  });

  const getRecord = (recordId: string, userId: string | null = DEMO_USER_ID) => {
    const server = request(app.getHttpServer()).get(`/records/${recordId}`);
    return userId ? server.set('x-user-id', userId) : server;
  };

  describe('autenticação', () => {
    it('retorna 401 quando o header X-User-Id está ausente', async () => {
      const res = await getRecord('record-0000', null);

      expect(res.status).toBe(401);
    });
  });

  describe('detalhes do próprio registro', () => {
    it('retorna os campos do Apêndice A para um registro em andamento', async () => {
      const res = await getRecord('record-0000');

      expect(res.status).toBe(200);
      expect(Object.keys(res.body as object).sort()).toEqual(DETAIL_FIELDS);
      expect(res.body).toMatchObject({
        recordId: 'record-0000',
        userId: DEMO_USER_ID,
        title: 'Registro-0000',
        status: RecordStatus.IN_PROGRESS,
        nOfImages: 2,
        nOfVideos: 1,
      });
      expect(res.body.startedAt).toEqual(expect.any(String));
      expect(res.body.finishedAt).toBe('');
      expect(res.body.dataType).toEqual(expect.arrayContaining(['IMAGE', 'VIDEO']));
      expect(res.body).not.toHaveProperty('nOfIVideos');
    });

    it('retorna os dados completos de um registro concluído', async () => {
      const res = await getRecord('record-0001');

      expect(res.status).toBe(200);
      expect(Object.keys(res.body as object).sort()).toEqual(DETAIL_FIELDS);
      expect(res.body).toMatchObject({
        recordId: 'record-0001',
        userId: DEMO_USER_ID,
        title: 'Registro-0001',
        status: RecordStatus.COMPLETED,
        nOfImages: 1,
        nOfVideos: 0,
      });
      expect(res.body.startedAt).toEqual(expect.any(String));
      expect(res.body.finishedAt).toEqual(expect.any(String));
      expect(res.body.finishedAt).not.toBe('');
      expect(res.body.dataType).toEqual(expect.arrayContaining(['IMAGE']));
    });
  });

  describe('registro inexistente ou de outro usuário', () => {
    it('retorna 404 para um registro que pertence a outro usuário', async () => {
      const res = await getRecord('record-0000', OTHER_USER_ID);

      expect(res.status).toBe(404);
    });

    it('retorna 404 para um recordId inexistente', async () => {
      const res = await getRecord('record-inexistente');

      expect(res.status).toBe(404);
    });
  });
});
