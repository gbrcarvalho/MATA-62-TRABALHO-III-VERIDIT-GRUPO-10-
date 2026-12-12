import { Purchase } from '../../domain/purchase.entity.js';

export class PurchaseListItemDto {
  id: string;
  packageId: string;
  status: string;
  paymentProvider: string;
  createdAt: string;
  paidAt?: string;

  static fromEntity(purchase: Purchase): PurchaseListItemDto {
    const dto = new PurchaseListItemDto();
    dto.id = purchase.id;
    dto.packageId = purchase.packageId;
    dto.status = purchase.status;
    dto.paymentProvider = purchase.paymentProvider;
    dto.createdAt = purchase.createdAt.toISOString();
    dto.paidAt = purchase.paidAt?.toISOString();
    return dto;
  }
}
