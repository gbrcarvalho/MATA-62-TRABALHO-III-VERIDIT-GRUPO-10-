import { PasswordResetMessage } from '../../src/domain/password-reset.js';
import { PasswordResetNotifier } from '../../src/domain/outbound-ports.js';

export class FakePasswordResetNotifier implements PasswordResetNotifier {
  messages: PasswordResetMessage[] = [];
  shouldFail = false;

  async send(message: PasswordResetMessage): Promise<void> {
    if (this.shouldFail) throw new Error('notification failed');

    this.messages.push(message);
  }

  get lastMessage(): PasswordResetMessage | undefined {
    return this.messages.at(-1);
  }

  reset(): void {
    this.messages = [];
    this.shouldFail = false;
  }
}
