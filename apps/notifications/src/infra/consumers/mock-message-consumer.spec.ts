import { MockMessageConsumer } from './mock-message-consumer.js';
import type { Message } from '@veridit/contracts';

const message: Message = {
  name: 'João Silva',
  email: 'joao@example.com',
  subject: 'Compra confirmada',
  content: '<p>Seus créditos foram liberados.</p>',
};

describe('MockMessageConsumer', () => {
  it('entrega a mensagem para o handler registrado', async () => {
    const consumer = new MockMessageConsumer();
    const handler = vi.fn().mockResolvedValue(undefined);

    await consumer.start(handler);
    await consumer.deliver(message);

    expect(handler).toHaveBeenCalledWith(message);
  });

  it('falha ao entregar sem start', async () => {
    const consumer = new MockMessageConsumer();

    await expect(consumer.deliver(message)).rejects.toThrow('MessageConsumer não foi iniciado');
  });

  it('para de entregar depois do stop', async () => {
    const consumer = new MockMessageConsumer();
    const handler = vi.fn().mockResolvedValue(undefined);

    await consumer.start(handler);
    await consumer.stop();

    await expect(consumer.deliver(message)).rejects.toThrow('MessageConsumer não foi iniciado');
    expect(handler).not.toHaveBeenCalled();
  });
});
