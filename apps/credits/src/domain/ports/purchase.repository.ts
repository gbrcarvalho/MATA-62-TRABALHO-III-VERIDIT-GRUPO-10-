import { Purchase } from '../purchase.entity.js';

export abstract class PurchaseRepository {
  abstract save(purchase: Purchase): Promise<Purchase>;
  abstract findById(id: string): Promise<Purchase | null>;
  abstract findByUserId(userId: string): Promise<Purchase[]>;
  abstract findByProviderReference(ref: string): Promise<Purchase | null>;
}
