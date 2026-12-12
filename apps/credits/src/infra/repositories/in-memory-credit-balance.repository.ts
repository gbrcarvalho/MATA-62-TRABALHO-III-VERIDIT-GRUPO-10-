import { CreditBalance } from '../../domain/credit-balance.entity.js';
import { CreditBalanceRepository } from '../../domain/ports/credit-balance.repository.js';

export class InMemoryCreditBalanceRepository extends CreditBalanceRepository {
  private readonly balances: Map<string, CreditBalance> = new Map();

  async findByUserId(userId: string): Promise<CreditBalance | null> {
    return this.balances.get(userId) ?? null;
  }

  async save(balance: CreditBalance): Promise<CreditBalance> {
    this.balances.set(balance.userId, balance);
    return balance;
  }

  async findOrCreate(userId: string): Promise<CreditBalance> {
    const existing = this.balances.get(userId);
    if (existing) return existing;
    const balance = new CreditBalance(userId);
    this.balances.set(userId, balance);
    return balance;
  }
}
