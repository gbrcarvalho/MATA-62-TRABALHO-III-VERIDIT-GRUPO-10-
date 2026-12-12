import { Account } from '../../src/domain/account.js';
import { AccountRepository } from '../../src/domain/outbound-ports.js';

/**
 * Repositório em memória usado só nos testes, para não depender
 * (nem alterar) o ./database/seed.json.
 */
export class FakeAccountsRepository implements AccountRepository {
  db: Account[] = [];

  async findByEmail(email: string) {
    return this.db.find((account) => account.email.toLowerCase() === email.toLowerCase());
  }

  async findByCpf(cpf: string) {
    const normalize = (value: string) => value.replace(/\D/g, '');
    return this.db.find((account) => normalize(account.cpf) === normalize(cpf));
  }

  async findById(id: string) {
    return this.db.find((account) => account.id === id);
  }

  async create(account: Account) {
    this.db.push(account);
    return account;
  }

  async updatePassword(id: string, passwordHash: string): Promise<void> {
    const index = this.db.findIndex((account) => account.id === id);
    if (index === -1) return;

    const account = this.db[index];
    this.db[index] = new Account(
      account.id,
      account.name,
      account.email,
      passwordHash,
      account.cpf,
      account.type,
      account.attributes,
      account.createdAt,
    );
  }

  reset() {
    this.db = [];
  }
}
