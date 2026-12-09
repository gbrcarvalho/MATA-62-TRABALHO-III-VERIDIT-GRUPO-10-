import {
  buildPasswordResetMessage,
  buildPurchaseConfirmationMessage,
  buildResetLink,
} from './email-builders.js';
import { escapeHtml } from './html.js';
import { parseMessage } from './message-validation.js';

describe('escapeHtml', () => {
  it('escapa os cinco caracteres perigosos', () => {
    expect(escapeHtml(`<a href="x">A & B's</a>`)).toBe(
      '&lt;a href=&quot;x&quot;&gt;A &amp; B&#39;s&lt;/a&gt;',
    );
  });

  it('preserva texto sem caracteres especiais', () => {
    expect(escapeHtml('Pacote Essencial 100')).toBe('Pacote Essencial 100');
  });
});

describe('buildPurchaseConfirmationMessage', () => {
  const input = {
    name: 'João Silva',
    email: 'joao@example.com',
    packageName: 'Essencial',
    creditAmount: 100,
    purchaseId: 'purchase-1',
  };

  it('mantém nome e e-mail crus e usa o pacote no assunto', () => {
    const message = buildPurchaseConfirmationMessage(input);

    expect(message.name).toBe('João Silva');
    expect(message.email).toBe('joao@example.com');
    expect(message.subject).toContain('Essencial');
  });

  it('informa a quantidade de créditos liberados', () => {
    expect(buildPurchaseConfirmationMessage(input).content).toContain(
      '<strong>100</strong> créditos liberados',
    );
  });

  it('usa singular quando há um único crédito', () => {
    const message = buildPurchaseConfirmationMessage({ ...input, creditAmount: 1 });

    expect(message.content).toContain('<strong>1</strong> crédito liberado');
  });

  it('escapa dados do usuário no HTML', () => {
    const message = buildPurchaseConfirmationMessage({
      ...input,
      packageName: '<script>alert(1)</script>',
      purchaseId: 'a&b"c',
    });

    expect(message.content).not.toContain('<script>');
    expect(message.content).toContain('&lt;script&gt;alert(1)&lt;/script&gt;');
    expect(message.content).toContain('a&amp;b&quot;c');
  });

  it('inclui a referência apenas quando o id é informado', () => {
    expect(buildPurchaseConfirmationMessage(input).content).toContain('Referência da compra');
    expect(
      buildPurchaseConfirmationMessage({ ...input, purchaseId: undefined }).content,
    ).not.toContain('Referência da compra');
  });

  it('gera payload aceito por parseMessage', () => {
    const message = buildPurchaseConfirmationMessage(input);

    expect(parseMessage(message)).toEqual(message);
  });
});

describe('buildResetLink', () => {
  it('codifica o token', () => {
    expect(buildResetLink('http://localhost:3000/reset-password', 'a+b/c=')).toBe(
      'http://localhost:3000/reset-password?token=a%2Bb%2Fc%3D',
    );
  });

  it('preserva query string existente', () => {
    expect(buildResetLink('http://localhost:3000/reset-password?lang=pt', 'abc')).toBe(
      'http://localhost:3000/reset-password?lang=pt&token=abc',
    );
  });
});

describe('buildPasswordResetMessage', () => {
  const input = {
    name: 'João Silva',
    email: 'joao@example.com',
    resetUrl: 'http://localhost:3000/reset-password',
    token: 'a+b/c=',
    expiresAt: new Date('2026-12-09T15:30:00Z'),
  };

  it('inclui o link com o token codificado', () => {
    const message = buildPasswordResetMessage(input);

    expect(message.content).toContain('token=a%2Bb%2Fc%3D');
    expect(message.content).toContain('O link expira em');
  });

  it('escapa a URL no atributo href', () => {
    const message = buildPasswordResetMessage({
      ...input,
      resetUrl: 'http://localhost:3000/reset-password?lang=pt&v="1"',
    });

    expect(message.content).toContain('&amp;v=&quot;1&quot;');
    expect(message.subject).toContain('senha');
  });

  it('mostra a expiração no horário de Brasília', () => {
    const message = buildPasswordResetMessage(input);

    expect(message.content).toContain('09/12/2026');
    expect(message.content).toContain('horário de Brasília');
  });

  it('mantém nome e e-mail crus para o renderer', () => {
    const message = buildPasswordResetMessage(input);

    expect(message.name).toBe('João Silva');
    expect(message.email).toBe('joao@example.com');
  });

  it('gera payload aceito por parseMessage', () => {
    const message = buildPasswordResetMessage(input);

    expect(parseMessage(message)).toEqual(message);
  });
});
