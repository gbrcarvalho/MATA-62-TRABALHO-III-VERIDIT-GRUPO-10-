import { describe, expect, it } from 'vitest';
import { DEFAULT_PASSWORD_RESET_URL, loadMailConfig } from './mail.config.js';

describe('loadMailConfig', () => {
  it('uses the default reset URL when PASSWORD_RESET_URL is not set', () => {
    expect(loadMailConfig({})).toEqual({ passwordResetUrl: DEFAULT_PASSWORD_RESET_URL });
  });

  it('uses PASSWORD_RESET_URL when set', () => {
    expect(loadMailConfig({ PASSWORD_RESET_URL: '  https://app.veridit.test/reset  ' })).toEqual({
      passwordResetUrl: 'https://app.veridit.test/reset',
    });
  });

  it('ignores an empty PASSWORD_RESET_URL', () => {
    expect(loadMailConfig({ PASSWORD_RESET_URL: '   ' })).toEqual({
      passwordResetUrl: DEFAULT_PASSWORD_RESET_URL,
    });
  });
});
