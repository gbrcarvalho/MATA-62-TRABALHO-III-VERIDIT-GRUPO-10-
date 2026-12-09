import { HtmlEmailRenderer } from './html-email-renderer.js';
import type { Message } from '@veridit/contracts';

const message: Message = {
  name: 'João Silva',
  email: 'joao@example.com',
  subject: 'Compra confirmada',
  content: '<p>Seus créditos foram liberados.</p>',
};

describe('HtmlEmailRenderer', () => {
  const renderer = new HtmlEmailRenderer();

  it('monta o EmailMessage com os dados da mensagem', () => {
    const email = renderer.render(message);

    expect(email.name).toBe(message.name);
    expect(email.email).toBe(message.email);
    expect(email.subject).toBe(message.subject);
    expect(email.html).toContain('<!doctype html>');
  });

  it('insere a saudação com o nome escapado', () => {
    const email = renderer.render({ ...message, name: '<script>alert(1)</script>' });

    expect(email.html).toContain('Olá, &lt;script&gt;alert(1)&lt;/script&gt;!');
    expect(email.html).not.toContain('<script>alert(1)</script>');
  });

  it('escapa o assunto no título', () => {
    const email = renderer.render({ ...message, subject: '<b>Assunto</b>' });

    expect(email.html).toContain('<title>&lt;b&gt;Assunto&lt;/b&gt;</title>');
  });

  it('insere o content como HTML confiável', () => {
    const email = renderer.render({
      ...message,
      content: '<a href="https://example.com">Redefinir senha</a>',
    });

    expect(email.html).toContain('<a href="https://example.com">Redefinir senha</a>');
  });

  it('usa saudação neutra quando o nome está vazio', () => {
    const email = renderer.render({ ...message, name: '   ' });

    expect(email.html).toContain('Olá!');
    expect(email.html).not.toContain('Olá, !');
  });
});
