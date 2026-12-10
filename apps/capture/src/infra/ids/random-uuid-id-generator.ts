import { randomUUID } from 'node:crypto';
import { IdGenerator } from '../../domain/ports/id-generator.js';

export class RandomUuidIdGenerator extends IdGenerator {
  next(): string {
    return randomUUID();
  }
}
