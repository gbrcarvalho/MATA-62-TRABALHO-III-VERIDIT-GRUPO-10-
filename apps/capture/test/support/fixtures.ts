import { TimestampProvider } from '@veridit/integrity';
import { IdGenerator } from '../../src/domain/ports/id-generator.js';

export class SequenceIdGenerator extends IdGenerator {
  private count = 0;

  next(): string {
    this.count += 1;
    return `capture-${this.count}`;
  }
}

export class FixedTimestampProvider extends TimestampProvider {
  constructor(private readonly date = new Date('2026-12-08T12:00:00.000Z')) {
    super();
  }

  now(): Date {
    return new Date(this.date);
  }
}
