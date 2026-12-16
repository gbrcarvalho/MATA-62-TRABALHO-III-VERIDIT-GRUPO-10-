// apps/web/src/services/credits.ts
import { api } from '@/lib/api';

export interface CreditPackage {
  id: string;
  name: string;
  credits: number;
  price: number; // ou priceInCents, dependendo de como o Gabriel mandar
  popular?: boolean;
}

export const creditsService = {
  getPackages: async (): Promise<CreditPackage[]> => {
    // Busca a lista de pacotes no Gateway
    const data = await api<any>('/credits/packages');
    
    // O backend pode retornar um array direto ou dentro de um objeto.
    // Vamos garantir que retorne um array.
    if (Array.isArray(data)) return data;
    if (Array.isArray(data.packages)) return data.packages;
    
    return [];
  },
};