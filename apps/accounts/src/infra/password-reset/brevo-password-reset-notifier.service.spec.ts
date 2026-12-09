import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  BrevoPasswordResetNotifier,
  BREVO_SEND_EMAIL_URL,
} from './brevo-password-reset-notifier.service.js';
import { MailConfig } from './mail.config.js';

describe('BrevoPasswordResetNotifier', () => {
  const config: MailConfig = {
    provider: 'brevo',
    passwordResetUrl: 'http://localhost:3000/reset-password',
    brevoApiKey: 'brevo-key',
    mailFromEmail: 'no-reply@veridit.test',
    mailFromName: 'Veridit',
  };

  const notifier = new BrevoPasswordResetNotifier(config);

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('posts the correct payload to Brevo', async () => {
    const fetchMock = vi.fn().mockResolvedValue({ ok: true, status: 201 });
    vi.stubGlobal('fetch', fetchMock);

    await notifier.send({
      name: 'Maria Silva',
      to: 'user@email.com',
      token: 'reset-token',
      expiresAt: new Date(),
    });

    expect(fetchMock).toHaveBeenCalledTimes(1);

    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe(BREVO_SEND_EMAIL_URL);
    expect(init.method).toBe('POST');
    expect(init.headers).toMatchObject({
      'api-key': 'brevo-key',
      'Content-Type': 'application/json',
    });

    const payload = JSON.parse(init.body);
    expect(payload.sender).toEqual({
      email: 'no-reply@veridit.test',
      name: 'Veridit',
    });
    expect(payload.to).toEqual([{ email: 'user@email.com' }]);
    expect(payload.subject).toEqual(expect.any(String));
    expect(payload.htmlContent).toContain('http://localhost:3000/reset-password?token=reset-token');
    expect(payload.textContent).toContain('http://localhost:3000/reset-password?token=reset-token');
  });

  it('propagates an HTTP failure', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: false, status: 500 }));

    await expect(
      notifier.send({
        name: 'Maria Silva',
        to: 'user@email.com',
        token: 'reset-token',
        expiresAt: new Date(),
      }),
    ).rejects.toThrow('Brevo email request failed with status 500');
  });

  it('propagates a network failure', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('network down')));

    await expect(
      notifier.send({
        name: 'Maria Silva',
        to: 'user@email.com',
        token: 'reset-token',
        expiresAt: new Date(),
      }),
    ).rejects.toThrow('network down');
  });
});
