// apps/web/src/contexts/AuthContext.tsx
'use client';

import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { useRouter } from 'next/navigation';
import { api } from '@/lib/api';
import type { Account, LoginResponse, LoginRequest } from '@/types/auth';

// 👇 Tipagem para as transações de crédito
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
  transactions: CreditTransaction[]; // 👈 Novo estado
  loading: boolean;
  login: (data: LoginRequest) => Promise<void>;
  logout: () => Promise<void>;
  addCredits: (amount: number, price: number) => void; // Adicionado o 'price'
  deductCredit: () => boolean;
  updateUser: (data: Partial<Account>) => void;
}

const AuthContext = createContext<AuthContextType>({} as AuthContextType);

const TOKEN_KEY = 'token';
const USER_KEY = 'user';
const CREDITS_KEY = 'user_credits';
const TRANSACTIONS_KEY = 'user_transactions'; // 👈 Nova chave

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<Account | null>(null);
  const [credits, setCredits] = useState<number>(0);
  const [transactions, setTransactions] = useState<CreditTransaction[]>([]);
  const [loading, setLoading] = useState(true);
  const router = useRouter();

  useEffect(() => {
    const storedUser = localStorage.getItem(USER_KEY);
    const storedCredits = localStorage.getItem(CREDITS_KEY);
    const storedTransactions = localStorage.getItem(TRANSACTIONS_KEY);
    
    if (storedUser) {
      try {
        setUser(JSON.parse(storedUser));
        setCredits(storedCredits ? Number(storedCredits) : 5);
        setTransactions(storedTransactions ? JSON.parse(storedTransactions) : []);
      } catch {
        localStorage.removeItem(USER_KEY);
        localStorage.removeItem(TOKEN_KEY);
      }
    }
    setLoading(false);
  }, []);

  async function login(data: LoginRequest) {
    const res = await api<LoginResponse>('/auth/login', {
      method: 'POST',
      body: JSON.stringify(data),
    });

    localStorage.setItem(TOKEN_KEY, res.accessToken);
    localStorage.setItem(USER_KEY, JSON.stringify(res.accountResponseDto));
    localStorage.setItem(CREDITS_KEY, '5');
    
    // Se for o primeiro login, cria uma transação de bônus
    const initialTx: CreditTransaction[] = [{
      id: Date.now().toString(),
      type: 'PURCHASE',
      amount: 5,
      description: 'Bônus de boas-vindas',
      date: new Date().toISOString()
    }];
    
    localStorage.setItem(TRANSACTIONS_KEY, JSON.stringify(initialTx));
    setCredits(5);
    setTransactions(initialTx);
    
    setUser(res.accountResponseDto);
    router.push('/dashboard');
  }

  async function logout() {
    try { await api('/auth/logout', { method: 'POST' }); } catch {}
    localStorage.removeItem(TOKEN_KEY);
    localStorage.removeItem(USER_KEY);
    localStorage.removeItem(CREDITS_KEY);
    localStorage.removeItem(TRANSACTIONS_KEY);
    setUser(null);
    setCredits(0);
    setTransactions([]);
    router.push('/login');
  }

  // 👇 Nova função de registrar transação
  function registerTransaction(type: 'PURCHASE' | 'CONSUMPTION', amount: number, description: string) {
    const newTx: CreditTransaction = {
      id: Date.now().toString() + Math.random().toString(36).substring(2, 5),
      type,
      amount,
      description,
      date: new Date().toISOString(),
    };
    const updatedTxs = [newTx, ...transactions];
    setTransactions(updatedTxs);
    localStorage.setItem(TRANSACTIONS_KEY, JSON.stringify(updatedTxs));
  }

  // Atualizado para receber o preço
  function addCredits(amount: number, price: number) {
    const newTotal = credits + amount;
    setCredits(newTotal);
    localStorage.setItem(CREDITS_KEY, String(newTotal));
    registerTransaction('PURCHASE', amount, `Compra de pacote de créditos (R$ ${price},00)`);
  }

  function deductCredit(): boolean {
    if (credits <= 0) return false;
    const newTotal = credits - 1;
    setCredits(newTotal);
    localStorage.setItem(CREDITS_KEY, String(newTotal));
    registerTransaction('CONSUMPTION', 1, 'Captura de tela processada');
    return true;
  }

  function updateUser(data: Partial<Account>) {
    if (!user) return;
    const updatedUser = { ...user, ...data };
    setUser(updatedUser);
    localStorage.setItem(USER_KEY, JSON.stringify(updatedUser));
  }

  return (
    <AuthContext.Provider value={{ user, credits, transactions, loading, login, logout, addCredits, deductCredit, updateUser }}>
      {children}
    </AuthContext.Provider>
  );
}

export const useAuth = () => useContext(AuthContext);