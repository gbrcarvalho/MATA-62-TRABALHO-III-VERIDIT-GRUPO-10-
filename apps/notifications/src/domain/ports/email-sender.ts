import { EmailMessage } from '../message.js';

export abstract class EmailSender {
  abstract send(message: EmailMessage): Promise<void>;
}
