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

// Contrato de POST /credits/purchases (apps/credits BillingDataDto e CreatePurchaseInputDto).
export interface BillingData {
  fullName: string;
  email: string;
  phone: string;
  cpf: string;
  zipCode: string;
  address: string;
  number: string;
  complement?: string;
  neighborhood: string;
  city: string;
  state: string;
}

export type PaymentProvider = 'pix' | 'mercadopago';

export interface CreatePurchaseResponse {
  id: string;
  status: string;
  paymentProvider: PaymentProvider;
  qrCode?: string;
  pixKey?: string;
  checkoutUrl?: string;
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

  createPurchase: async (
    packageId: string,
    paymentProvider: PaymentProvider,
    billingData: BillingData,
  ): Promise<CreatePurchaseResponse> => {
    return api<CreatePurchaseResponse>('/credits/purchases', {
      method: 'POST',
      body: JSON.stringify({ packageId, paymentProvider, billingData }),
    });
  },
};
