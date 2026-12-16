// apps/web/src/app/credits/page.tsx
'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useAuth } from '@/contexts/AuthContext';
import { Header } from '@/components/Header';
import { creditsService, type CreditPackage } from '@/services/credits';

const currencyFormatter = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });

export default function CreditsPage() {
  const { user } = useAuth();
  const router = useRouter();
  
  const [packages, setPackages] = useState<CreditPackage[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);

  useEffect(() => {
    async function loadPackages() {
      try {
        const data = await creditsService.getPackages();
        setPackages(data);
      } catch (err) {
        console.error('Erro ao buscar pacotes:', err);
        setError(true);
      } finally {
        setLoading(false);
      }
    }

    if (user) {
      loadPackages();
    }
  }, [user]);

  if (!user) return null;

  return (
    <div className="min-h-screen bg-slate-50">
      <Header />

      <main className="max-w-5xl mx-auto px-4 py-12">
        <div className="text-center mb-12">
          <h1 className="text-4xl font-extrabold text-slate-800 mb-4">Adquira mais Créditos</h1>
          <p className="text-lg text-slate-600 max-w-2xl mx-auto">
            Cada captura de tela consome 1 crédito. Escolha o pacote ideal para o seu escritório e continue utilizando o Veridit sem interrupções.
          </p>
        </div>

        {loading ? (
          <div className="flex justify-center items-center h-64">
            <p className="text-lg text-slate-500">Carregando pacotes...</p>
          </div>
        ) : error ? (
          <div className="flex justify-center items-center h-64">
            <p className="text-lg text-red-600">Não foi possível carregar os pacotes. Tente novamente mais tarde.</p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-8 max-w-4xl mx-auto">
            {packages.map((pkg) => {
              const price = pkg.priceInCents / 100;

              return (
                <div 
                  key={pkg.id} 
                  className="relative bg-white rounded-2xl p-8 flex flex-col items-center border-2 border-slate-200 shadow-sm transition-transform hover:-translate-y-1"
                >
                  <h3 className="text-xl font-bold text-slate-800 mb-2">{pkg.name}</h3>
                  
                  <div className="flex items-center gap-2 my-4">
                    <span className="text-5xl">🪙</span>
                    <span className="text-5xl font-extrabold text-slate-900">{pkg.credits}</span>
                  </div>
                  
                  <p className="text-slate-500 mb-8">créditos</p>
                  
                  <div className="mt-auto w-full">
                    <p className="text-center text-3xl font-bold text-slate-800 mb-6">
                      {currencyFormatter.format(price)}
                    </p>
                    <button 
                      onClick={() => router.push(`/credits/checkout?packageId=${pkg.id}&credits=${pkg.credits}&price=${price}`)}
                      className="w-full py-3 rounded-lg font-bold text-lg transition-colors bg-slate-100 text-slate-800 hover:bg-slate-200"
                    >
                      Comprar
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </main>
    </div>
  );
}
