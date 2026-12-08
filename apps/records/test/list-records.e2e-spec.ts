import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';

import { AppModule } from '../src/app.module.js';
import { RecordStatus } from '../src/enums/record-status.enum.js';
import { RECORDS_REPOSITORY } from '../src/interfaces/records-repository.interface.js';
import { ListRecordsQuery } from '../src/list-records.query.js';
import {
  DEMO_USER_ID,
  FakeRecordsRepository,
  OTHER_USER_ID,
} from './support/fake-records.repository.js';

type ListItem = {
  recordId: string;
  title: string;
  startedAt: string;
  finishedAt: string;
  status: RecordStatus;
};

type ListBody = {
  items: ListItem[];
  page: number;
  pageSize: number;
  total: number;
};

const LIST_ITEM_FIELDS = ['finishedAt', 'recordId', 'startedAt', 'status', 'title'];

describe('GET /records (e2e) — REQ-12', () => {
  let app: INestApplication;

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleRef.createNestApplication();
    await app.init();
  });

  afterAll(async () => {
    await app.close();
  });

  const getRecords = (query = '', userId: string | null = DEMO_USER_ID) => {
    const server = request(app.getHttpServer()).get(`/records${query}`);
    return userId ? server.set('x-user-id', userId) : server;
  };

  describe('autenticação e validação', () => {
    it('retorna 401 quando o header X-User-Id está ausente', async () => {
      const res = await getRecords('?page=1', null);

      expect(res.status).toBe(401);
    });

    it('retorna 400 quando a página não é informada', async () => {
      const res = await getRecords();

      expect(res.status).toBe(400);
    });

    it('retorna 400 quando a página não é um número', async () => {
      const res = await getRecords('?page=abc');

      expect(res.status).toBe(400);
    });
  });

  describe('listagem do usuário', () => {
    it('retorna apenas os registros do usuário e os campos do Apêndice A', async () => {
      const res = await getRecords('?page=1&pageSize=10');

      expect(res.status).toBe(200);

      const body = res.body as ListBody;
      expect(body.page).toBe(1);
      expect(body.pageSize).toBe(10);
      expect(body.total).toBe(2);
      expect(body.items).toHaveLength(2);
      expect(body.items.map((item) => item.recordId)).toEqual(['record-0001', 'record-0000']);

      for (const item of body.items) {
        expect(Object.keys(item).sort()).toEqual(LIST_ITEM_FIELDS);
        expect(item.title).toEqual(expect.any(String));
        expect(item.startedAt).toEqual(expect.any(String));
        expect(typeof item.status).toBe('number');
      }
    });

    it('não retorna registros de outro usuário', async () => {
      const res = await getRecords('?page=1', OTHER_USER_ID);

      expect(res.status).toBe(200);
      expect(res.body).toMatchObject({
        items: [],
        page: 1,
        pageSize: 10,
        total: 0,
      });
    });

    it('usa pageSize 10 por padrão', async () => {
      const res = await getRecords('?page=1');

      expect(res.status).toBe(200);
      expect(res.body.pageSize).toBe(10);
    });

    it('ordena por startedAt do mais recente para o mais antigo', async () => {
      const res = await getRecords('?page=1&pageSize=10');

      expect(res.status).toBe(200);
      expect(res.body.items.map((item: ListItem) => item.recordId)).toEqual([
        'record-0001',
        'record-0000',
      ]);
    });
  });

  describe('filtro por status', () => {
    it('filtra registros concluídos', async () => {
      const res = await getRecords('?page=1&status=COMPLETED');

      expect(res.status).toBe(200);
      expect(res.body.total).toBe(1);
      expect(res.body.items).toHaveLength(1);
      expect(res.body.items[0]).toMatchObject({
        recordId: 'record-0001',
        status: RecordStatus.COMPLETED,
      });
    });

    it('filtra registros em andamento', async () => {
      const res = await getRecords('?page=1&status=IN_PROGRESS');

      expect(res.status).toBe(200);
      expect(res.body.total).toBe(1);
      expect(res.body.items).toHaveLength(1);
      expect(res.body.items[0]).toMatchObject({
        recordId: 'record-0000',
        status: RecordStatus.IN_PROGRESS,
      });
    });
  });

  describe('paginação', () => {
    it('pagina depois de filtrar e mantém o total correto', async () => {
      const firstPage = await getRecords('?page=1&pageSize=1');
      expect(firstPage.status).toBe(200);
      expect(firstPage.body).toMatchObject({
        page: 1,
        pageSize: 1,
        total: 2,
      });
      expect(firstPage.body.items.map((item: ListItem) => item.recordId)).toEqual([
        'record-0001',
      ]);

      const secondPage = await getRecords('?page=2&pageSize=1');
      expect(secondPage.status).toBe(200);
      expect(secondPage.body).toMatchObject({
        page: 2,
        pageSize: 1,
        total: 2,
      });
      expect(secondPage.body.items.map((item: ListItem) => item.recordId)).toEqual([
        'record-0000',
      ]);
    });

    it('retorna página vazia com o total correto além do fim', async () => {
      const res = await getRecords('?page=3&pageSize=1');

      expect(res.status).toBe(200);
      expect(res.body).toMatchObject({
        items: [],
        page: 3,
        pageSize: 1,
        total: 2,
      });
    });
  });
});

describe('GET /records (e2e) — contrato entre service e repositório', () => {
  let app: INestApplication;
  const repository = new FakeRecordsRepository();

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(RECORDS_REPOSITORY)
      .useValue(repository)
      .compile();
    app = moduleRef.createNestApplication();
    await app.init();
  });

  beforeEach(() => repository.reset());

  afterAll(async () => {
    await app.close();
  });

  it('preserva o total informado pelo repositório', async () => {
    repository.totalOverride = 25;

    const res = await request(app.getHttpServer())
      .get('/records?page=1&pageSize=10')
      .set('x-user-id', DEMO_USER_ID);

    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({
      page: 1,
      pageSize: 10,
      total: 25,
    });
  });

  it('repassa usuário, página, pageSize e status para o repositório', async () => {
    const res = await request(app.getHttpServer())
      .get('/records?page=2&pageSize=2&status=COMPLETED')
      .set('x-user-id', DEMO_USER_ID);

    expect(res.status).toBe(200);
    expect(repository.lastQuery?.userId).toBe(DEMO_USER_ID);
    expect(repository.lastQuery?.query).toBeInstanceOf(ListRecordsQuery);
    expect(repository.lastQuery?.query.page).toBe(2);
    expect(repository.lastQuery?.query.pageSize).toBe(2);
    expect(repository.lastQuery?.query.status).toBe(RecordStatus.COMPLETED);
  });

  it('mapeia o registro para o DTO enxuto da listagem', async () => {
    const res = await request(app.getHttpServer())
      .get('/records?page=1&pageSize=10')
      .set('x-user-id', DEMO_USER_ID);

    expect(res.status).toBe(200);
    expect(res.body.items).toHaveLength(2);

    for (const item of res.body.items) {
      expect(Object.keys(item).sort()).toEqual(LIST_ITEM_FIELDS);
      expect(item).not.toHaveProperty('userId');
      expect(item).not.toHaveProperty('dataType');
      expect(item).not.toHaveProperty('nOfImages');
      expect(item).not.toHaveProperty('nOfVideos');
    }
  });
});
