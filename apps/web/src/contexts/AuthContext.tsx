'use client';

import { useRouter } from 'next/navigation';
import { api } from '@/lib/api';
import type { Account, LoginResponse, LoginRequest } from '@/types/auth';
import { createContext, useContext, useEffect, useState, useCallback, type ReactNode } from 'react';

export interface CreditTransaction {
  id: string;
  type: 'PURCHASE' | 'CONSUMPTION';
  amount: number;
  description: string;
  date: string;
}

interface AuthContextType {
  user: Account | null;
  credits: number;
  transactions: CreditTransaction[];
  loading: boolean;
  login: (data: LoginRequest) => Promise<void>;
  logout: () => Promise<void>;
  buyCredits: (packageId: string, billingData: any, paymentProvider: string) => Promise<void> 
  deductCredit: () => Promise<boolean>; // Agora é assíncrono (chama a API de reserva/commit)
  updateUser: (data: Partial<Account>) => void;
  refreshBalance: () => Promise<void>;
}

const AuthContext = createContext<AuthContextType>({} as AuthContextType);

const TOKEN_KEY = 'token';
const USER_KEY = 'user';

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<Account | null>(null);
  const [credits, setCredits] = useState<number>(0);
  const [transactions, setTransactions] = useState<CreditTransaction[]>([]);
  const [loading, setLoading] = useState(true);
  const router = useRouter();

  // Busca o saldo real ao carregar
     const refreshBalance = useCallback(async () => {
    try {
      // O README confirma que a rota é essa
      const res = await api<any>('/credits/balance');
      
      // Tenta ler o saldo de várias formas que o backend possa enviar
      const currentBalance = res.balance ?? res.amount ?? res.credits ?? 0;
      setCredits(currentBalance);
    } catch (err) {
      console.warn('Não foi possível buscar o saldo real. Usando 0.', err);
      setCredits(0);
    }
  }, []);

useEffect(() => {
    const storedUser = localStorage.getItem(USER_KEY);
    if (storedUser) {
      try {
        setUser(JSON.parse(storedUser));
        refreshBalance();
      } catch {
        localStorage.removeItem(USER_KEY);
        localStorage.removeItem(TOKEN_KEY);
      }
    }
    setLoading(false);
  }, [refreshBalance]);

  async function login(data: LoginRequest) {
    const res = await api<LoginResponse>('/auth/login', {
      method: 'POST',
      body: JSON.stringify(data),
    });

    localStorage.setItem(TOKEN_KEY, res.accessToken);
    localStorage.setItem(USER_KEY, JSON.stringify(res.accountResponseDto));
    
    setUser(res.accountResponseDto);
    await refreshBalance(); // Busca o saldo real do usuário
    router.push('/dashboard');
  }

  async function logout() {
    try { await api('/auth/logout', { method: 'POST' }); } catch {}
    localStorage.removeItem(TOKEN_KEY);
    localStorage.removeItem(USER_KEY);
    setUser(null);
    setCredits(0);
    setTransactions([]);
    router.push('/login');
  }

  // Compra de créditos real
   async function buyCredits(packageId: string, billingData: any, paymentProvider: string) {
    try {
      // Chama a API real passando o payload que o Gabriel configurou no Controller
      await api('/credits/purchases', {
        method: 'POST',
        body: JSON.stringify({ 
          packageId, 
          billingData, 
          paymentProvider 
        }),
      });
      await refreshBalance(); // Atualiza o saldo
    } catch (err) {
      console.error('Erro ao comprar créditos:', err);
      throw err;
    }
  }

  // Consome crédito (usando o fluxo de reserva e commit)
  async function deductCredit(): Promise<boolean> {
    try {
      // 1. Reserva 1 crédito
      const reservation = await api<{ id: string }>('/credits/reservations', {
        method: 'POST',
        body: JSON.stringify({ amount: 1 }),
      });

      // 2. Commita a reserva (efetiva o débito)
      await api(`/credits/reservations/${reservation.id}/commit`, {
        method: 'POST',
      });

      await refreshBalance(); // Atualiza o saldo na tela
      return true;
    } catch (err) {
      console.error('Erro ao consumir crédito:', err);
      return false;
    }
  }

  function updateUser(data: Partial<Account>) {
    if (!user) return;
    const updatedUser = { ...user, ...data };
    setUser(updatedUser);
    localStorage.setItem(USER_KEY, JSON.stringify(updatedUser));
  }

  return (
    <AuthContext.Provider value={{ user, credits, transactions, loading, login, logout, buyCredits, deductCredit, updateUser, refreshBalance }}>
      {children}
    </AuthContext.Provider>
  );
}

export const useAuth = () => useContext(AuthContext);