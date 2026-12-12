// apps/web/src/components/Header.tsx
'use client';

import Link from 'next/link';
import { useAuth } from '@/contexts/AuthContext';

export function Header() {
  const { user, credits, logout } = useAuth();

  if (!user) return null; // Só mostra o header se estiver logado

  return (
    <header className="bg-white border-b border-slate-200 sticky top-0 z-40">
      <div className="max-w-6xl mx-auto px-4 py-3 flex justify-between items-center">
        
        {/* Logo e Navegação Principal */}
        <div className="flex items-center gap-8">
          <Link href="/dashboard" className="text-xl font-extrabold text-blue-600 tracking-tight">
            Veridit
          </Link>
          <nav className="hidden md:flex gap-4">
            <Link href="/dashboard" className="text-sm font-medium text-slate-600 hover:text-blue-600 transition-colors">
              Dashboard
            </Link>
            <Link href="/records" className="text-sm font-medium text-slate-600 hover:text-blue-600 transition-colors">
              Registros
            </Link>
            <Link href="/profile" className="text-sm font-medium text-slate-600 hover:text-blue-600 transition-colors">
              Meu Perfil
            </Link>
          </nav>
        </div>

        {/* Área do Usuário e Créditos */}
        <div className="flex items-center gap-4">
          
          {/* Indicador de Créditos */}
          <div className="flex items-center gap-2 bg-slate-100 px-3 py-1.5 rounded-full border border-slate-200">
            <span className="text-lg">🪙</span>
            <span className="font-bold text-slate-800">{credits}</span>
            <span className="text-xs text-slate-500 font-medium hidden sm:inline">créditos</span>
          </div>

          {/* Botão de Comprar */}
          <Link 
            href="/credits" 
            className="bg-emerald-500 text-white text-sm font-semibold px-4 py-1.5 rounded-md hover:bg-emerald-600 transition-colors"
          >
            Comprar
          </Link>

          <div className="h-6 w-px bg-slate-300 mx-1"></div>

          {/* Sair */}
          <button 
            onClick={() => logout()} 
            className="text-sm font-medium text-red-600 hover:text-red-800 transition-colors"
          >
            Sair
          </button>
        </div>
      </div>
    </header>
  );
}