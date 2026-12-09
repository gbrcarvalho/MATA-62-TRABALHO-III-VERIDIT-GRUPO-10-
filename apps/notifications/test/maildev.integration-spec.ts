import { MailDev, type Servers } from 'maildev';
import { loadEmailQueueConfig } from '@veridit/messaging';
import { NodemailerEmailSender } from '../src/infra/mail/nodemailer-email-sender.js';
import type { NotificationsConfig } from '../src/infra/config/notifications.config.js';
import { HtmlEmailRenderer } from '../src/infra/renderers/html-email-renderer.js';
import { SendEmailService } from '../src/application/send-email.service.js';
import { MockMessageConsumer } from '../src/infra/consumers/mock-message-consumer.js';

const SMTP_HOST = '127.0.0.1';
const SMTP_PORT = Number(process.env.MAILDEV_SMTP_PORT ?? 1025);

const FROM_EMAIL = 'no-reply@veridit.local';
const FROM_NAME = 'Veridit';
const TO_EMAIL = 'joao@example.com';

const config: NotificationsConfig = {
  queue: loadEmailQueueConfig({ QUEUE_PROVIDER: 'memory' }),
  mail: {
    host: SMTP_HOST,
    port: SMTP_PORT,
    secure: false,
    fromEmail: FROM_EMAIL,
    fromName: FROM_NAME,
  },
};

describe('MailDev integration', () => {
  let maildev: MailDev;
  let storage: Servers['storage'];
  let consumer: MockMessageConsumer;

  beforeAll(async () => {
    maildev = new MailDev({
      smtp: SMTP_PORT,
      ip: SMTP_HOST,
      disableWeb: true,
      silent: true,
    });

    try {
      const servers = await maildev.start();
      storage = servers.storage;
    } catch (error) {
      throw new Error(
        `Não foi possível iniciar o MailDev em ${SMTP_HOST}:${SMTP_PORT}. ` +
          'Verifique se a porta está livre ou configure MAILDEV_SMTP_PORT.',
        { cause: error },
      );
    }

    await storage.deleteAll();

    const sender = new NodemailerEmailSender(config);
    const service = new SendEmailService(new HtmlEmailRenderer(), sender);
    consumer = new MockMessageConsumer();
    await consumer.start((message) => service.execute(message));
  });

  afterAll(async () => {
    await consumer?.stop();

    if (maildev?.isRunning()) {
      await maildev.stop();
    }
  });

  it('envia o e-mail renderizado para o MailDev', async () => {
    const subject = `Veridit integração ${Date.now()}`;

    await consumer.deliver({
      name: 'João Silva',
      email: TO_EMAIL,
      subject,
      content: '<p>Seus créditos foram liberados.</p>',
    });

    const email = await waitForMessage(storage, subject);

    expect(email.to.map((address) => address.address)).toContain(TO_EMAIL);
    expect(email.from.map((address) => address.address)).toContain(FROM_EMAIL);
    expect(email.subject).toBe(subject);
    expect(email.html).toContain('Olá, João Silva!');
    expect(email.html).toContain('Seus créditos foram liberados.');
  }, 15000);
});

async function waitForMessage(storage: Servers['storage'], subject: string) {
  const deadline = Date.now() + 10000;

  while (Date.now() < deadline) {
    const messages = await storage.getAll();
    const found = messages.find((message) => message.subject === subject);

    if (found) return found;

    await new Promise((resolve) => setTimeout(resolve, 100));
  }

  throw new Error(`A mensagem "${subject}" não chegou ao MailDev em 10 segundos`);
}
