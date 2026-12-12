import { Purchase } from '../../domain/purchase.entity.js';

export class CreatePurchaseResponseDto {
  id: string;
  status: string;
  paymentProvider: string;
  checkoutUrl?: string;
  qrCode?: string;
  pixKey?: string;

  static fromResult(
    purchase: Purchase,
    extra: { checkoutUrl?: string; qrCode?: string; pixKey?: string },
  ): CreatePurchaseResponseDto {
    const dto = new CreatePurchaseResponseDto();
    dto.id = purchase.id;
    dto.status = purchase.status;
    dto.paymentProvider = purchase.paymentProvider;
    dto.checkoutUrl = extra.checkoutUrl;
    dto.qrCode = extra.qrCode;
    dto.pixKey = extra.pixKey;
    return dto;
  }
}
