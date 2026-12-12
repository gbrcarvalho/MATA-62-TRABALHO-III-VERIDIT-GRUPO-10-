import { CreditBalance } from '../../domain/credit-balance.entity.js';

export class CreditBalanceDto {
  userId: string;
  available: number;
  reserved: number;
  updatedAt: string;

  static fromEntity(balance: CreditBalance): CreditBalanceDto {
    const dto = new CreditBalanceDto();
    dto.userId = balance.userId;
    dto.available = balance.available;
    dto.reserved = balance.reserved;
    dto.updatedAt = balance.updatedAt.toISOString();
    return dto;
  }
}
