export abstract class TimestampProvider {
  abstract now(): Date;
}

export class SystemTimestampProvider extends TimestampProvider {
  now(): Date {
    return new Date();
  }
}
