import { CreditBalance } from '../credit-balance.entity.js';

export abstract class CreditBalanceRepository {
  abstract findByUserId(userId: string): Promise<CreditBalance | null>;
  abstract save(balance: CreditBalance): Promise<CreditBalance>;
  abstract findOrCreate(userId: string): Promise<CreditBalance>;
}
