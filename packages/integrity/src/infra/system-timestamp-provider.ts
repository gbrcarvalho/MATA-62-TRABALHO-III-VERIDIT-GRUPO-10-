import { TimestampProvider } from '../domain/ports/timestamp-provider.js';

export class SystemTimestampProvider extends TimestampProvider {
  now(): Date {
    return new Date();
  }
}
