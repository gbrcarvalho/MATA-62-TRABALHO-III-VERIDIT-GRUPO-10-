import { parseMessage, InvalidMessageError } from './message-validation.js';
import { Message } from './message.js';

const valid: Message = {
  name: 'João Silva',
  email: 'joao@example.com',
  subject: 'Compra confirmada',
  content: '<p>Seus créditos foram liberados.</p>',
};

describe('parseMessage', () => {
  it('aceita o Buffer do amqplib', () => {
    expect(parseMessage(Buffer.from(JSON.stringify(valid)))).toEqual(valid);
  });

  it('aceita string JSON', () => {
    expect(parseMessage(JSON.stringify(valid))).toEqual(valid);
  });

  it('aceita o objeto já decodificado', () => {
    expect(parseMessage(valid)).toEqual(valid);
  });

  it('remove espaços de name, email e subject e preserva o content', () => {
    const parsed = parseMessage({
      ...valid,
      name: '  João  ',
      email: '  joao@example.com ',
      subject: '  Assunto  ',
      content: '  <p>conteúdo</p>  ',
    });

    expect(parsed.name).toBe('João');
    expect(parsed.email).toBe('joao@example.com');
    expect(parsed.subject).toBe('Assunto');
    expect(parsed.content).toBe('  <p>conteúdo</p>  ');
  });

  it('rejeita JSON inválido', () => {
    expect(() => parseMessage('não é json')).toThrow(InvalidMessageError);
  });

  it.each([
    ['payload nulo', null],
    ['payload em array', []],
    ['payload primitivo', 'texto'],
  ])('rejeita %s', (_label, raw) => {
    expect(() => parseMessage(raw)).toThrow(InvalidMessageError);
  });

  it.each(['name', 'email', 'subject', 'content'] as const)(
    'rejeita campo ausente: %s',
    (field) => {
      const payload: Record<string, unknown> = { ...valid };
      delete payload[field];

      expect(() => parseMessage(payload)).toThrow(InvalidMessageError);
    },
  );

  it.each([
    ['name vazio', { ...valid, name: '   ' }],
    ['content vazio', { ...valid, content: '' }],
    ['email inválido', { ...valid, email: 'joao' }],
    ['subject não string', { ...valid, subject: 42 }],
  ])('rejeita %s', (_label, payload) => {
    expect(() => parseMessage(payload)).toThrow(InvalidMessageError);
  });
});
