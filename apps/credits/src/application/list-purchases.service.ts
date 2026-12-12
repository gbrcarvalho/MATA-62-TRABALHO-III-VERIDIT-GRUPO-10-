import { Injectable } from '@nestjs/common';
import { PurchaseRepository } from '../domain/ports/purchase.repository.js';
import { Purchase } from '../domain/purchase.entity.js';

@Injectable()
export class ListPurchasesService {
  constructor(private readonly purchases: PurchaseRepository) {}

  async execute(userId: string): Promise<Purchase[]> {
    return this.purchases.findByUserId(userId);
  }
}
