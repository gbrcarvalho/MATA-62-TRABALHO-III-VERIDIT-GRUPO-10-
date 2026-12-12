import { Purchase } from '../../domain/purchase.entity.js';
import { PurchaseRepository } from '../../domain/ports/purchase.repository.js';

export class InMemoryPurchaseRepository extends PurchaseRepository {
  private readonly purchases: Map<string, Purchase> = new Map();

  async save(purchase: Purchase): Promise<Purchase> {
    this.purchases.set(purchase.id, purchase);
    return purchase;
  }

  async findById(id: string): Promise<Purchase | null> {
    return this.purchases.get(id) ?? null;
  }

  async findByUserId(userId: string): Promise<Purchase[]> {
    return [...this.purchases.values()]
      .filter((p) => p.userId === userId)
      .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());
  }

  async findByProviderReference(ref: string): Promise<Purchase | null> {
    for (const purchase of this.purchases.values()) {
      if (purchase.providerReference === ref) return purchase;
    }
    return null;
  }
}
