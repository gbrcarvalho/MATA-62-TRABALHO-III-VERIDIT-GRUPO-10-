import type { Message } from '@veridit/contracts';
import { EmailMessage } from '../message.js';

export abstract class EmailRenderer {
  abstract render(message: Message): EmailMessage;
}
