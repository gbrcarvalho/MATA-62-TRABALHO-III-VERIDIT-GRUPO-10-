import { vi } from 'vitest';
import { EmailQueuePublisher } from '@veridit/messaging';
import { EmailQueueLifecycle } from './email-queue.lifecycle.js';

function createPublisher(close: () => Promise<void>): EmailQueuePublisher {
  return { publish: vi.fn(), close };
}

describe('EmailQueueLifecycle', () => {
  it('fecha o publisher no shutdown', async () => {
    const close = vi.fn().mockResolvedValue(undefined);
    const lifecycle = new EmailQueueLifecycle(createPublisher(close));

    await lifecycle.onApplicationShutdown();

    expect(close).toHaveBeenCalledTimes(1);
  });

  it('não impede o shutdown quando o fechamento falha', async () => {
    const close = vi.fn().mockRejectedValue(new Error('conexão perdida'));
    const lifecycle = new EmailQueueLifecycle(createPublisher(close));

    await expect(lifecycle.onApplicationShutdown()).resolves.toBeUndefined();
    expect(close).toHaveBeenCalledTimes(1);
  });
});
