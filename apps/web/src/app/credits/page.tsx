
'use client';

//import Link from 'next/link'; erro de linting, unused import verificar
import { useRouter } from 'next/navigation';
import { useAuth } from '@/contexts/AuthContext';
import { Header } from '@/components/Header';

const PACKAGES = [
  { id: 'p10', credits: 10, price: 100, name: 'Pacote Básico', popular: false },
  { id: 'p20', credits: 20, price: 190, name: 'Pacote Profissional', popular: true },
  { id: 'p30', credits: 30, price: 280, name: 'Pacote Escritório', popular: false },
];

export default function CreditsPage() {
  const { user } = useAuth();
  const router = useRouter();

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

        <div className="grid grid-cols-1 md:grid-cols-3 gap-8 max-w-4xl mx-auto">
          {PACKAGES.map((pkg) => (
            <div
              key={pkg.id}
              className={`relative bg-white rounded-2xl p-8 flex flex-col items-center border-2 transition-transform hover:-translate-y-1 ${
                pkg.popular ? 'border-blue-600 shadow-xl scale-105 z-10' : 'border-slate-200 shadow-sm'
              }`}
            >
              {pkg.popular && (
                <span className="absolute top-0 left-1/2 -translate-x-1/2 -translate-y-1/2 bg-blue-600 text-white text-xs font-bold uppercase tracking-wide py-1 px-4 rounded-full">
                  Mais Vendido
                </span>
              )}

              <h3 className="text-xl font-bold text-slate-800 mb-2">{pkg.name}</h3>

              <div className="flex items-center gap-2 my-4">
                <span className="text-5xl">🪙</span>
                <span className="text-5xl font-extrabold text-slate-900">{pkg.credits}</span>
              </div>

              <p className="text-slate-500 mb-8">créditos</p>

              <div className="mt-auto w-full">
                <p className="text-center text-3xl font-bold text-slate-800 mb-6">
                  R$ {pkg.price},00
                </p>
                <button
                  onClick={() => router.push(`/credits/checkout?credits=${pkg.credits}&price=${pkg.price}`)}
                  className={`w-full py-3 rounded-lg font-bold text-lg transition-colors ${
                    pkg.popular
                      ? 'bg-blue-600 text-white hover:bg-blue-700'
                      : 'bg-slate-100 text-slate-800 hover:bg-slate-200'
                  }`}
                >
                  Comprar
                </button>
              </div>
            </div>
          ))}
        </div>
      </main>
    </div>
  );
}
