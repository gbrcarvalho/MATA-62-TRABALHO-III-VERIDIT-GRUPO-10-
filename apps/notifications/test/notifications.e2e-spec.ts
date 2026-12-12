import { INestApplication } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import { AppModule } from '../src/app.module.js';
import { EmailSender } from '../src/domain/ports/email-sender.js';
import { MessageConsumer } from '../src/domain/ports/message-consumer.js';
import { MockMessageConsumer } from '../src/infra/consumers/mock-message-consumer.js';
import { CapturingEmailSender } from './support/capturing-email-sender.js';

describe('Notifications e2e', () => {
  let app: INestApplication;
  const sender = new CapturingEmailSender();

  beforeAll(async () => {
    const moduleRef: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    })
      .overrideProvider(EmailSender)
      .useValue(sender)
      .compile();

    app = moduleRef.createNestApplication();
    await app.init();
  });

  afterAll(() => app.close());

  it('entrega a mensagem pelo consumidor em memória e envia o e-mail', async () => {
    const consumer = app.get<MockMessageConsumer>(MessageConsumer);

    await consumer.deliver({
      name: 'João Silva',
      email: 'joao@example.com',
      subject: 'Compra confirmada',
      content: '<p>Seus créditos foram liberados.</p>',
    });

    expect(sender.messages).toHaveLength(1);
    expect(sender.messages[0]).toMatchObject({
      name: 'João Silva',
      email: 'joao@example.com',
      subject: 'Compra confirmada',
    });
    expect(sender.messages[0]?.html).toContain('Seus créditos foram liberados.');
  });
});
