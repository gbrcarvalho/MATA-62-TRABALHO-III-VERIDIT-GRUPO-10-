import { SendEmailService } from './send-email.service.js';
import { EmailRenderer } from '../domain/ports/email-renderer.js';
import { EmailSender } from '../domain/ports/email-sender.js';
import type { Message } from '@veridit/contracts';
import type { EmailMessage } from '../domain/message.js';

const message: Message = {
  name: 'João Silva',
  email: 'joao@example.com',
  subject: 'Compra confirmada',
  content: '<p>Seus créditos foram liberados.</p>',
};

const email: EmailMessage = {
  name: message.name,
  email: message.email,
  subject: message.subject,
  html: '<p>Seus créditos foram liberados.</p>',
};

function buildService() {
  const renderer = { render: vi.fn().mockReturnValue(email) };
  const sender = { send: vi.fn().mockResolvedValue(undefined) };
  const service = new SendEmailService(
    renderer as unknown as EmailRenderer,
    sender as unknown as EmailSender,
  );

  return { service, renderer, sender };
}

describe('SendEmailService', () => {
  it('renderiza a mensagem antes de enviar', async () => {
    const { service, renderer, sender } = buildService();

    await service.execute(message);

    expect(renderer.render).toHaveBeenCalledWith(message);
    expect(sender.send).toHaveBeenCalledWith(email);
    expect(renderer.render.mock.invocationCallOrder[0]).toBeLessThan(
      sender.send.mock.invocationCallOrder[0],
    );
  });

  it('propaga a falha do sender', async () => {
    const { service, sender } = buildService();
    sender.send.mockRejectedValue(new Error('SMTP fora do ar'));

    await expect(service.execute(message)).rejects.toThrow('SMTP fora do ar');
  });

  it('não envia quando o render falha', async () => {
    const { service, renderer, sender } = buildService();
    renderer.render.mockImplementation(() => {
      throw new Error('render falhou');
    });

    await expect(service.execute(message)).rejects.toThrow('render falhou');
    expect(sender.send).not.toHaveBeenCalled();
  });
});
