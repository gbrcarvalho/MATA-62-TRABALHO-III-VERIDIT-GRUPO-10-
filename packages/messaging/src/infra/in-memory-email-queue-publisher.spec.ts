import { vi } from 'vitest';
import type { Message } from '@veridit/contracts';
import { InMemoryEmailQueuePublisher } from './in-memory-email-queue-publisher.js';

function createLogger() {
  return { warn: vi.fn() };
}

function message(overrides: Partial<Message> = {}): Message {
  return {
    name: 'João Silva',
    email: 'joao@example.com',
    subject: 'Compra confirmada',
    content: '<p>Seus créditos foram liberados.</p>',
    ...overrides,
  };
}

describe('InMemoryEmailQueuePublisher', () => {
  it('começa vazio', () => {
    const publisher = new InMemoryEmailQueuePublisher(createLogger());

    expect(publisher.published).toEqual([]);
  });

  it('avisa no construtor que a fila é em memória', () => {
    const logger = createLogger();

    new InMemoryEmailQueuePublisher(logger);

    expect(logger.warn).toHaveBeenCalledTimes(1);
    expect(logger.warn).toHaveBeenCalledWith(expect.stringContaining('em memória'));
  });

  it('usa console como logger padrão', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});

    try {
      new InMemoryEmailQueuePublisher();

      expect(warn).toHaveBeenCalledTimes(1);
    } finally {
      warn.mockRestore();
    }
  });

  it('publica as mensagens na ordem de envio', async () => {
    const publisher = new InMemoryEmailQueuePublisher(createLogger());
    const first = message({ subject: 'primeira' });
    const second = message({ subject: 'segunda' });

    await publisher.publish(first);
    await publisher.publish(second);

    expect(publisher.published.map((item) => item.subject)).toEqual(['primeira', 'segunda']);
  });

  it('copia a mensagem para não refletir mutações do chamador', async () => {
    const publisher = new InMemoryEmailQueuePublisher(createLogger());
    const original = message();

    await publisher.publish(original);
    original.subject = 'alterado';

    expect(publisher.published[0].subject).toBe('Compra confirmada');
  });

  it('limpa as mensagens publicadas', async () => {
    const publisher = new InMemoryEmailQueuePublisher(createLogger());

    await publisher.publish(message());
    publisher.clear();

    expect(publisher.published).toEqual([]);
  });

  it('fecha sem falhar e preserva as mensagens em memória', async () => {
    const publisher = new InMemoryEmailQueuePublisher(createLogger());

    await publisher.publish(message());

    await expect(publisher.close()).resolves.toBeUndefined();
    await expect(publisher.close()).resolves.toBeUndefined();
    expect(publisher.published).toHaveLength(1);
  });
});
