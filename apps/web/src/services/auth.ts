// apps/web/src/services/auth.ts
import { api } from '@/lib/api';

// Tipos (Ajuste se o seu estiver diferente)
export type UserTypeStr = 'COMMON' | 'LAWYER';
export type UserTypeRaw = 0 | 1 | UserTypeStr;

export interface Account {
  id: string;
  name: string;
  email: string;
  cpf: string;
  oab: string | null;
  type: UserTypeRaw;
  createAt: string;
}

export interface LoginResponse {
  accessToken: string;
  tokenType: string;
  expiresIn: number;
  accountResponseDto: Account;
}

export interface RegisterRequest {
  name: string;
  email: string;
  password: string;
  cpf: string;
  oab?: string;
  type: UserTypeStr;
}

export interface LoginRequest {
  email: string;
  password: string;
}

export const authService = {
  // Login
  login: async (data: LoginRequest): Promise<LoginResponse> => {
    return api('/auth/login', {
      method: 'POST',
      body: JSON.stringify(data),
    });
  },

  // Cadastro
  register: async (data: RegisterRequest): Promise<Account> => {
    return api('/accounts', {
      method: 'POST',
      body: JSON.stringify(data),
    });
  },

  // 👇 INTEGRAÇÃO REAL: Recuperação de Senha
  forgotPassword: async (email: string): Promise<{ message: string }> => {
    return api('/auth/forgot-password', {
      method: 'POST',
      body: JSON.stringify({ email }),
    });
  },

  // 👇 INTEGRAÇÃO REAL: Redefinir Senha
  resetPassword: async (token: string, newPassword: string): Promise<{ message: string }> => {
    return api('/auth/reset-password', {
      method: 'POST',
      // 👇 Mude de "newPassword" para "password"
      body: JSON.stringify({ token, password: newPassword }), 
    });
  },
};

// Helper para exibir o tipo no perfil
export function userTypeLabel(userType: UserTypeRaw): string {
  if (userType === 0 || userType === 'COMMON') return 'Comum';
  if (userType === 1 || userType === 'LAWYER') return 'Advogado';
  return 'Desconhecido';
}