// apps/web/src/app/credits/history/page.tsx
'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useAuth } from '@/contexts/AuthContext';
import { Header } from '@/components/Header';
import { creditsService, type CreditPackage, type PurchaseItem } from '@/services/credits';

const statusLabels: Record<string, string> = {
  PENDING: 'Pendente',
  PAID: 'Pago',
  CANCELLED: 'Cancelado',
  EXPIRED: 'Expirado',
};

export default function CreditHistoryPage() {
  const { user } = useAuth();

  const [purchases, setPurchases] = useState<PurchaseItem[]>([]);
  const [packages, setPackages] = useState<CreditPackage[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);

  useEffect(() => {
    async function loadHistory() {
      try {
        const [purchasesData, packagesData] = await Promise.all([
          creditsService.listPurchases(),
          creditsService.getPackages(),
        ]);
        setPurchases(purchasesData);
        setPackages(packagesData);
      } catch (err) {
        console.error('Erro ao buscar histórico de compras:', err);
        setError(true);
      } finally {
        setLoading(false);
      }
    }

    if (user) {
      loadHistory();
    }
  }, [user]);

  if (!user) return null;

  function findPackage(packageId: string) {
    return packages.find((pkg) => pkg.id === packageId);
  }

  return (
    <div className="min-h-screen bg-slate-50">
      <Header />

      <main className="max-w-4xl mx-auto px-4 py-10">
        <div className="mb-8 flex items-center justify-between">
          <div>
            <h1 className="text-3xl font-bold text-slate-800">Extrato de Créditos</h1>
            <p className="text-slate-500 mt-1">Acompanhe suas compras de créditos.</p>
          </div>
          <Link href="/dashboard" className="px-4 py-2 bg-slate-200 text-slate-700 font-semibold rounded-md hover:bg-slate-300 transition-colors">
            Voltar
          </Link>
        </div>

        <div className="bg-white rounded-xl shadow-sm border border-slate-200 overflow-hidden">
          {loading ? (
            <div className="p-12 text-center text-slate-500">
              <p className="text-lg">Carregando histórico...</p>
            </div>
          ) : error ? (
            <div className="p-12 text-center text-red-600">
              <p className="text-lg">Não foi possível carregar o histórico. Tente novamente mais tarde.</p>
            </div>
          ) : purchases.length === 0 ? (
            <div className="p-12 text-center text-slate-500 flex flex-col items-center">
              <span className="text-4xl mb-4">📄</span>
              <p className="text-lg font-medium">Nenhuma compra encontrada.</p>
            </div>
          ) : (
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-sm text-slate-500">
                  <th className="px-6 py-4 font-medium">Data</th>
                  <th className="px-6 py-4 font-medium">Pacote</th>
                  <th className="px-6 py-4 font-medium">Situação</th>
                  <th className="px-6 py-4 font-medium text-right">Créditos</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {purchases.map((purchase) => {
                  const pkg = findPackage(purchase.packageId);

                  return (
                    <tr key={purchase.id} className="hover:bg-slate-50 transition-colors">
                      <td className="px-6 py-4 text-sm text-slate-600 whitespace-nowrap">
                        {new Date(purchase.createdAt).toLocaleDateString('pt-BR', {
                          day: '2-digit', month: '2-digit', year: 'numeric',
                          hour: '2-digit', minute: '2-digit'
                        })}
                      </td>
                      <td className="px-6 py-4 text-sm font-medium text-slate-800">
                        {pkg?.name ?? purchase.packageId}
                      </td>
                      <td className="px-6 py-4 text-sm text-slate-600">
                        {statusLabels[purchase.status] ?? purchase.status}
                      </td>
                      <td className={`px-6 py-4 text-sm font-bold text-right whitespace-nowrap ${
                        purchase.status === 'PAID' ? 'text-green-600' : 'text-slate-400'
                      }`}>
                        {pkg ? `+${pkg.credits} créditos` : '—'}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </div>
      </main>
    </div>
  );
}
