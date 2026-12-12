import { Message } from './message.js';

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export class InvalidMessageError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'InvalidMessageError';
  }
}

/**
 * Valida o payload recebido da fila e devolve uma `Message`.
 * Aceita o `Buffer` do amqplib, a string JSON ou o objeto já decodificado.
 */
export function parseMessage(raw: unknown): Message {
  const payload = decode(raw);

  if (typeof payload !== 'object' || payload === null || Array.isArray(payload)) {
    throw new InvalidMessageError('payload deve ser um objeto JSON');
  }

  const record = payload as Record<string, unknown>;

  return {
    name: requiredString(record, 'name', true),
    email: requiredEmail(record),
    subject: requiredString(record, 'subject', true),
    content: requiredString(record, 'content', false),
  };
}

function decode(raw: unknown): unknown {
  if (Buffer.isBuffer(raw)) return parseJson(raw.toString('utf8'));
  if (typeof raw === 'string') return parseJson(raw);
  return raw;
}

function parseJson(value: string): unknown {
  try {
    return JSON.parse(value) as unknown;
  } catch {
    throw new InvalidMessageError('payload não é um JSON válido');
  }
}

function requiredString(record: Record<string, unknown>, field: string, trim: boolean): string {
  const value = record[field];

  if (typeof value !== 'string' || value.trim() === '') {
    throw new InvalidMessageError(`campo "${field}" deve ser uma string não vazia`);
  }

  return trim ? value.trim() : value;
}

function requiredEmail(record: Record<string, unknown>): string {
  const email = requiredString(record, 'email', true);

  if (!EMAIL_PATTERN.test(email)) {
    throw new InvalidMessageError('campo "email" deve ser um e-mail válido');
  }

  return email;
}
