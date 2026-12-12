// apps/web/src/app/credits/checkout/page.tsx
'use client';

import { useState, Suspense } from 'react';
import { useSearchParams, useRouter } from 'next/navigation';
import Link from 'next/link';
import { useAuth } from '@/contexts/AuthContext';
import { Header } from '@/components/Header';

function CheckoutForm() {
  const { user, buyCredits } = useAuth();
  const router = useRouter();
  const searchParams = useSearchParams();
  
  const creditsToBuy = Number(searchParams.get('credits')) || 10;
  const price = Number(searchParams.get('price')) || 100;
  const packageId = searchParams.get('id') || 'p10'; // Assumindo que o ID do pacote venha na URL

  const [paymentMethod, setPaymentMethod] = useState<'pix' | 'mercadopago'>('pix');
  const [isProcessing, setIsProcessing] = useState(false);
  const [showInvoice, setShowInvoice] = useState(false);
  const [error, setError] = useState('');

  // Estados do Formulário de Faturamento
  const [billingData, setBillingData] = useState({
    name: user?.name || '',
    document: '', // CPF ou CNPJ
    email: user?.email || '',
    zipCode: '',
    address: '',
    city: '',
    state: '',
  });

  if (!user) return null;

  function updateBilling(field: string, value: string) {
    setBillingData(prev => ({ ...prev, [field]: value }));
  }

  async function handleFinishPayment(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    setIsProcessing(true);
    
    try {
      // Envia os dados para o backend do Gabriel
      await buyCredits(packageId, billingData, paymentMethod);
      
      // Se der certo, mostra a Nota Fiscal e não redireciona imediatamente
      setIsProcessing(false);
      setShowInvoice(true);
    } catch (err: any) {
      setError(err.message || 'Erro ao processar pagamento. Verifique os dados.');
      setIsProcessing(false);
    }
  }

  return (
    <div className="min-h-screen bg-slate-50">
      <Header />

      <main className="max-w-5xl mx-auto px-4 py-12">
        <div className="mb-8">
          <Link href="/credits" className="text-blue-600 hover:underline text-sm font-medium mb-4 inline-block">
            &larr; Voltar para os pacotes
          </Link>
          <h1 className="text-3xl font-bold text-slate-800">Finalizar Compra</h1>
        </div>

        {error && (
          <div className="mb-6 p-4 bg-red-100 text-red-700 rounded-xl border border-red-200">
            {error}
          </div>
        )}

        <form onSubmit={handleFinishPayment} className="grid grid-cols-1 lg:grid-cols-3 gap-8">
          
          {/* Formulário de Faturamento (Coluna Esquerda) */}
          <div className="lg:col-span-2 space-y-6">
            <div className="bg-white rounded-2xl shadow-sm border border-slate-200 p-8">
              <h2 className="text-xl font-bold text-slate-800 mb-6 flex items-center gap-2">
                🧾 Dados de Faturamento
              </h2>
              
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="md:col-span-2">
                  <label className="block text-sm font-medium text-slate-700 mb-1">Nome / Razão Social</label>
                  <input required type="text" value={billingData.name} onChange={e => updateBilling('name', e.target.value)}
                    className="w-full px-4 py-2 border border-slate-300 rounded-md focus:ring-2 focus:ring-blue-500" />
                </div>
                
                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-1">CPF / CNPJ</label>
                  <input required type="text" placeholder="000.000.000-00" value={billingData.document} onChange={e => updateBilling('document', e.target.value)}
                    className="w-full px-4 py-2 border border-slate-300 rounded-md focus:ring-2 focus:ring-blue-500" />
                </div>
                
                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-1">E-mail para nota</label>
                  <input required type="email" value={billingData.email} onChange={e => updateBilling('email', e.target.value)}
                    className="w-full px-4 py-2 border border-slate-300 rounded-md focus:ring-2 focus:ring-blue-500" />
                </div>

                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-1">CEP</label>
                  <input required type="text" placeholder="00000-000" value={billingData.zipCode} onChange={e => updateBilling('zipCode', e.target.value)}
                    className="w-full px-4 py-2 border border-slate-300 rounded-md focus:ring-2 focus:ring-blue-500" />
                </div>

                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-1">Cidade</label>
                  <input required type="text" value={billingData.city} onChange={e => updateBilling('city', e.target.value)}
                    className="w-full px-4 py-2 border border-slate-300 rounded-md focus:ring-2 focus:ring-blue-500" />
                </div>

                <div className="md:col-span-2">
                  <label className="block text-sm font-medium text-slate-700 mb-1">Endereço Completo</label>
                  <input required type="text" placeholder="Rua, Número, Bairro" value={billingData.address} onChange={e => updateBilling('address', e.target.value)}
                    className="w-full px-4 py-2 border border-slate-300 rounded-md focus:ring-2 focus:ring-blue-500" />
                </div>
                
                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-1">Estado (UF)</label>
                  <input required type="text" maxLength={2} placeholder="SP" value={billingData.state} onChange={e => updateBilling('state', e.target.value.toUpperCase())}
                    className="w-full px-4 py-2 border border-slate-300 rounded-md focus:ring-2 focus:ring-blue-500" />
                </div>
              </div>
            </div>
          </div>

          {/* Resumo e Pagamento (Coluna Direita) */}
          <div className="space-y-6">
            <div className="bg-white rounded-2xl shadow-sm border border-slate-200 p-8">
              <h2 className="text-xl font-bold text-slate-800 mb-6 border-b border-slate-100 pb-4">Resumo</h2>
              
              <div className="flex justify-between items-center mb-4">
                <span className="text-slate-600">Pacote</span>
                <span className="font-bold text-slate-800">{creditsToBuy} 🪙</span>
              </div>
              <div className="flex justify-between items-center mb-6">
                <span className="text-slate-600">Total</span>
                <span className="text-2xl font-extrabold text-blue-600">R$ {price},00</span>
              </div>

              <h3 className="font-semibold text-slate-700 mb-3">Forma de Pagamento</h3>
              <div className="grid grid-cols-2 gap-2 mb-6">
                <button type="button" onClick={() => setPaymentMethod('pix')}
                  className={`p-2 text-sm font-medium border rounded-lg flex flex-col items-center justify-center gap-1 ${paymentMethod === 'pix' ? 'border-blue-600 bg-blue-50 text-blue-700' : 'border-slate-200 text-slate-600'}`}>
                  <span className="text-xl">⚡</span> Pix
                </button>
                <button type="button" onClick={() => setPaymentMethod('mercadopago')}
                  className={`p-2 text-sm font-medium border rounded-lg flex flex-col items-center justify-center gap-1 ${paymentMethod === 'mercadopago' ? 'border-blue-600 bg-blue-50 text-blue-700' : 'border-slate-200 text-slate-600'}`}>
                  <span className="text-xl">💳</span> Mercado Pago
                </button>
              </div>

              <button type="submit" disabled={isProcessing}
                className="w-full bg-emerald-600 text-white font-bold py-3 rounded-xl hover:bg-emerald-700 transition-colors disabled:opacity-50 flex justify-center items-center gap-2">
                {isProcessing ? 'Processando...' : 'Finalizar e Emitir Nota'}
              </button>
            </div>
          </div>
        </form>
      </main>

      {/* MODAL DE NOTA FISCAL (Exibido após a compra) */}
      {showInvoice && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm">
          <div className="bg-white rounded-2xl shadow-2xl w-full max-w-md overflow-hidden animate-in fade-in zoom-in duration-200 p-8 text-center">
            <div className="w-20 h-20 bg-green-100 text-green-600 rounded-full flex items-center justify-center mx-auto mb-6 text-4xl">
              ✓
            </div>
            <h2 className="text-2xl font-bold text-slate-800 mb-2">Pagamento Aprovado!</h2>
            <p className="text-slate-600 mb-6">Sua nota fiscal foi gerada com sucesso.</p>
            
            <div className="bg-slate-50 border border-slate-200 p-4 rounded-xl text-left mb-8">
              <p className="text-xs text-slate-500 mb-1">Nota Fiscal Eletrônica (Simulação)</p>
              <p className="font-mono text-sm font-bold text-slate-800 mb-2">NF-e nº 000{Date.now().toString().slice(-4)}</p>
              <p className="text-sm text-slate-700">Faturado para: {billingData.name}</p>
              <p className="text-sm text-slate-700">Doc: {billingData.document}</p>
              <p className="text-sm text-slate-700 mt-2 font-bold">Valor: R$ {price},00</p>
            </div>

            <button 
              onClick={() => router.push('/dashboard?payment=success')}
              className="w-full bg-blue-600 text-white font-bold py-3 rounded-xl hover:bg-blue-700 transition-colors">
              Ir para o Dashboard
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

export default function CheckoutPage() {
  return (
    <Suspense fallback={<div className="text-center mt-20">Carregando checkout...</div>}>
      <CheckoutForm />
    </Suspense>
  );
}