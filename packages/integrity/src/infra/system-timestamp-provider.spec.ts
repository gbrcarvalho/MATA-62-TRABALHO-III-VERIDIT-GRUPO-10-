import { describe, expect, it } from 'vitest';
import { SystemTimestampProvider } from './system-timestamp-provider.js';

describe('SystemTimestampProvider', () => {
  it('devolve a data atual do relógio do sistema', () => {
    const before = Date.now();
    const now = new SystemTimestampProvider().now().getTime();
    const after = Date.now();

    expect(now).toBeGreaterThanOrEqual(before);
    expect(now).toBeLessThanOrEqual(after);
  });
});
