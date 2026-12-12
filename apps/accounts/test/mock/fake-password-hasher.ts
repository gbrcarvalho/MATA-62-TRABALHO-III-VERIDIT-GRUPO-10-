import { PasswordHasher } from '../../src/domain/outbound-ports.js';

const HASH_PREFIX = 'hashed:';

export class FakePasswordHasher implements PasswordHasher {
  async hash(password: string): Promise<string> {
    return `${HASH_PREFIX}${password}`;
  }

  async compare(password: string, hash: string): Promise<boolean> {
    return hash === `${HASH_PREFIX}${password}`;
  }
}
