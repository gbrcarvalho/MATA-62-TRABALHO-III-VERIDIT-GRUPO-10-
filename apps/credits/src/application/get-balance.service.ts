import { Injectable } from '@nestjs/common';
import { CreditBalanceRepository } from '../domain/ports/credit-balance.repository.js';
import { CreditBalance } from '../domain/credit-balance.entity.js';

@Injectable()
export class GetBalanceService {
  constructor(private readonly balances: CreditBalanceRepository) {}

  async execute(userId: string): Promise<CreditBalance> {
    return this.balances.findOrCreate(userId);
  }
}
