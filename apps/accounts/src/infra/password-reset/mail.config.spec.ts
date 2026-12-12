import { describe, expect, it } from 'vitest';
import { buildPasswordResetLink } from './build-password-reset-link.js';
import { DEFAULT_PASSWORD_RESET_URL, loadMailConfig } from './mail.config.js';

describe('buildPasswordResetLink', () => {
  it('appends the token with a question mark', () => {
    expect(buildPasswordResetLink('http://localhost:3000/reset-password', 'abc')).toBe(
      'http://localhost:3000/reset-password?token=abc',
    );
  });

  it('appends the token with an ampersand when the URL already has a query', () => {
    expect(buildPasswordResetLink('http://localhost:3000/reset-password?lang=pt', 'abc')).toBe(
      'http://localhost:3000/reset-password?lang=pt&token=abc',
    );
  });

  it('encodes the token', () => {
    expect(buildPasswordResetLink('http://localhost:3000/reset-password', 'a b&c')).toBe(
      'http://localhost:3000/reset-password?token=a%20b%26c',
    );
  });
});

describe('loadMailConfig', () => {
  it('defaults to the console provider outside production', () => {
    expect(loadMailConfig({})).toEqual({
      provider: 'console',
      passwordResetUrl: DEFAULT_PASSWORD_RESET_URL,
    });
  });

  it('loads the Brevo configuration', () => {
    const config = loadMailConfig({
      MAIL_PROVIDER: 'BREVO',
      BREVO_API_KEY: 'key',
      MAIL_FROM_EMAIL: 'no-reply@veridit.test',
      MAIL_FROM_NAME: 'Veridit',
      PASSWORD_RESET_URL: 'https://app.veridit.test/reset',
    });

    expect(config).toEqual({
      provider: 'brevo',
      passwordResetUrl: 'https://app.veridit.test/reset',
      brevoApiKey: 'key',
      mailFromEmail: 'no-reply@veridit.test',
      mailFromName: 'Veridit',
    });
  });

  it('loads the queue provider without Brevo credentials', () => {
    const config = loadMailConfig({
      MAIL_PROVIDER: 'QUEUE',
      PASSWORD_RESET_URL: 'https://app.veridit.test/reset',
    });

    expect(config).toEqual({
      provider: 'queue',
      passwordResetUrl: 'https://app.veridit.test/reset',
    });
  });

  it('accepts the queue provider in production', () => {
    const config = loadMailConfig({ NODE_ENV: 'production', MAIL_PROVIDER: 'queue' });

    expect(config.provider).toBe('queue');
    expect(config.brevoApiKey).toBeUndefined();
  });

  it('rejects the console provider in production', () => {
    expect(() => loadMailConfig({ NODE_ENV: 'production', MAIL_PROVIDER: 'console' })).toThrow(
      'MAIL_PROVIDER=console não é permitido em produção',
    );
  });

  it('rejects an unknown provider', () => {
    expect(() => loadMailConfig({ MAIL_PROVIDER: 'sendgrid' })).toThrow('MAIL_PROVIDER inválido');
  });

  it('fails when the Brevo configuration is incomplete', () => {
    expect(() => loadMailConfig({ MAIL_PROVIDER: 'brevo' })).toThrow(
      'BREVO_API_KEY, MAIL_FROM_EMAIL, MAIL_FROM_NAME',
    );
  });
});
