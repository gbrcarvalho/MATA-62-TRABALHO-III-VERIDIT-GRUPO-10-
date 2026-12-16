// apps/web/src/services/credits.ts
import { api } from '@/lib/api';

// Contrato de GET /credits/packages (apps/credits PackageDto).
// totalPrice é em centavos.
export interface CreditPackageDto {
  id: string;
  name: string;
  creditAmount: number;
  pricePerCredit: number;
  totalPrice: number;
  benefits: string;
}

export interface CreditPackage {
  id: string;
  name: string;
  credits: number;
  priceInCents: number;
  benefits: string;
}

// Contrato de GET /credits/purchases (apps/credits PurchaseListItemDto).
export interface PurchaseItem {
  id: string;
  packageId: string;
  status: string;
  paymentProvider: string;
  createdAt: string;
  paidAt?: string;
}

function toCreditPackage(dto: CreditPackageDto): CreditPackage {
  return {
    id: dto.id,
    name: dto.name,
    credits: dto.creditAmount,
    priceInCents: dto.totalPrice,
    benefits: dto.benefits,
  };
}

export const creditsService = {
  getPackages: async (): Promise<CreditPackage[]> => {
    const data = await api<CreditPackageDto[] | { packages: CreditPackageDto[] }>('/credits/packages');

    const list = Array.isArray(data) ? data : data.packages;
    if (!Array.isArray(list)) return [];

    return list.map(toCreditPackage);
  },

  listPurchases: async (): Promise<PurchaseItem[]> => {
    const data = await api<PurchaseItem[]>('/credits/purchases');
    return Array.isArray(data) ? data : [];
  },
};
