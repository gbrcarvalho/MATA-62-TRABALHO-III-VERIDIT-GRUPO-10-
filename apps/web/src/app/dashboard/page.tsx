// apps/web/src/app/dashboard/page.tsx
'use client';

import { useAuth } from '@/contexts/AuthContext';
import { Header } from '@/components/Header';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { Suspense, useState, useEffect } from 'react';
import { fetchRecords } from '@/services/records'; // 👈 Importando o serviço

function DashboardContent() {
  const { user, credits } = useAuth();
  const searchParams = useSearchParams();
  const paymentSuccess = searchParams.get('payment') === 'success';

  // 👇 Novo estado para guardar o total de capturas
  const [totalCaptures, setTotalCaptures] = useState<number | null>(null);

  // 👇 Busca a quantidade de registros assim que a tela abre
  useEffect(() => {
    if (!user) return;
    
    // Passamos pageSize: 1 porque só queremos o "total" que vem no retorno,
    // não precisamos baixar a lista inteira para o Dashboard.
    fetchRecords(user.id, { page: 1, pageSize: 1 })
      .then((res) => setTotalCaptures(res.total))
      .catch((err) => console.error("Erro ao buscar total de capturas:", err));
  }, [user]);

  if (!user) return null;

  return (
    <div className="min-h-screen bg-slate-50">
      <Header />
      
      <main className="max-w-6xl mx-auto px-4 py-10">
        
        {/* Alerta de Pagamento Aprovado */}
        {paymentSuccess && (
          <div className="mb-8 p-4 bg-green-100 border border-green-200 text-green-800 rounded-xl flex items-center gap-3 animate-in fade-in slide-in-from-top-4">
            <span className="text-2xl">🎉</span>
            <div>
              <p className="font-bold">Pagamento aprovado!</p>
              <p className="text-sm">Seus créditos já foram adicionados ao seu saldo.</p>
            </div>
          </div>
        )}

        {/* Cabeçalho de Boas-Vindas */}
        <div className="mb-8">
          <h1 className="text-3xl font-bold text-slate-800">
            Olá, {user.name.split(' ')[0]}!
          </h1>
          <p className="text-slate-500 mt-1">
            Bem-vindo ao seu painel de controle do Veridit.
          </p>
        </div>

        {/* Grid de Cards */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          
          {/* Card 1: Saldo de Créditos */}
          <div className="bg-white p-6 rounded-xl shadow-sm border border-slate-200 flex flex-col justify-between">
            <div>
              <p className="text-sm font-medium text-slate-500 mb-1">Saldo Atual</p>
              <div className="flex items-center gap-2">
                <span className="text-4xl">🪙</span>
                <span className="text-4xl font-bold text-slate-800">{credits}</span>
              </div>
              <p className="text-sm text-slate-400 mt-2">
                Créditos disponíveis para capturas.
              </p>
            </div>
            <div className="mt-6 space-y-2">
              <Link 
                href="/credits" 
                className="block text-center w-full bg-blue-50 text-blue-600 font-semibold py-2 rounded-md hover:bg-blue-100 transition-colors"
              >
                Adicionar Créditos
              </Link>
              <Link 
                href="/credits/history" 
                className="block text-center w-full text-slate-500 text-sm font-medium hover:text-slate-800 transition-colors"
              >
                Ver Extrato
              </Link>
            </div>
          </div>

          {/* Card 2: Ação Rápida - Registros */}
          <div className="bg-white p-6 rounded-xl shadow-sm border border-slate-200 flex flex-col justify-between">
            <div>
              <p className="text-sm font-medium text-slate-500 mb-1">Suas Capturas</p>
              
              {/* 👇 Aqui está a mágica: Mostra '...' enquanto carrega, depois o número */}
              <p className="text-4xl font-bold text-slate-800">
                {totalCaptures === null ? '...' : totalCaptures}
              </p>
              
              <p className="text-sm text-slate-400 mt-2">
                Acesse a área de registros para visualizar o histórico completo.
              </p>
            </div>
            <Link 
              href="/records" 
              className="mt-6 text-center w-full bg-slate-800 text-white font-semibold py-2 rounded-md hover:bg-slate-900 transition-colors"
            >
              Ir para Registros
            </Link>
          </div>

          {/* Card 3: Informações da Conta */}
          <div className="bg-white p-6 rounded-xl shadow-sm border border-slate-200 flex flex-col justify-between">
            <div>
              <p className="text-sm font-medium text-slate-500 mb-1">Sua Conta</p>
              <p className="text-lg font-semibold text-slate-800 truncate" title={user.email}>
                {user.email}
              </p>
              <div className="mt-2 flex items-center gap-2">
                <span className="text-xs font-medium text-slate-500">Tipo:</span>
                <span className="inline-flex items-center px-2 py-0.5 rounded-full text-xs font-bold bg-slate-100 text-slate-700">
                  {user.type === 0 || user.type === 'COMMON' ? 'Comum' : 'Advogado'}
                </span>
              </div>
            </div>
            <Link 
              href="/profile" 
              className="mt-6 text-center w-full border border-slate-300 text-slate-700 font-semibold py-2 rounded-md hover:bg-slate-50 transition-colors"
            >
              Gerenciar Perfil
            </Link>
          </div>

        </div>
      </main>
    </div>
  );
}

export default function DashboardPage() {
  return (
    <Suspense fallback={<div className="text-center mt-20">Carregando painel...</div>}>
      <DashboardContent />
    </Suspense>
  );
}