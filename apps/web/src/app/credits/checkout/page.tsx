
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
  const packageId = `p${creditsToBuy}`;

  const [paymentMethod, setPaymentMethod] = useState<'pix' | 'mercadopago'>('pix');
  const [isProcessing, setIsProcessing] = useState(false);

  if (!user) return null;

   async function handleFinishPayment() {
    setIsProcessing(true);
    
    try {
      // Passa o ID do pacote (ex: 'p20') para a API
      await buyCredits(packageId);
      router.push('/dashboard?payment=success');
    } catch (error) {
      alert('Erro ao processar pagamento.');
    } finally {
      setIsProcessing(false);
    }
  }

  return (
    <div className="min-h-screen bg-slate-50">
      <Header />

      <main className="max-w-4xl mx-auto px-4 py-12">
        <div className="mb-8">
          <Link href="/credits" className="text-blue-600 hover:underline text-sm font-medium mb-4 inline-block">
            &larr; Voltar para os pacotes
          </Link>
          <h1 className="text-3xl font-bold text-slate-800">Finalizar Compra</h1>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
          
          {/* Resumo do Pedido */}
          <div className="bg-white rounded-2xl shadow-sm border border-slate-200 p-8 h-fit">
            <h2 className="text-xl font-bold text-slate-800 mb-6 border-b border-slate-100 pb-4">Resumo do Pedido</h2>
            
            <div className="flex justify-between items-center mb-4">
              <span className="text-slate-600">Pacote de Créditos</span>
              <span className="font-bold text-slate-800">{creditsToBuy} 🪙</span>
            </div>
            
            <div className="flex justify-between items-center mb-6">
              <span className="text-slate-600">Taxa de Serviço</span>
              <span className="font-bold text-green-600">Grátis</span>
            </div>
            
            <div className="flex justify-between items-center pt-4 border-t border-slate-100">
              <span className="text-lg font-bold text-slate-800">Total</span>
              <span className="text-2xl font-extrabold text-blue-600">R$ {price},00</span>
            </div>
          </div>

          {/* Formas de Pagamento */}
          <div className="bg-white rounded-2xl shadow-sm border border-slate-200 p-8">
            <h2 className="text-xl font-bold text-slate-800 mb-6">Forma de Pagamento</h2>
            
            {/* Seletor de Métodos */}
            <div className="grid grid-cols-2 gap-4 mb-6">
              <button 
                onClick={() => setPaymentMethod('pix')}
                className={`flex flex-col items-center justify-center p-4 rounded-xl border-2 transition-colors ${
                  paymentMethod === 'pix' ? 'border-blue-600 bg-blue-50' : 'border-slate-200 hover:border-slate-300'
                }`}
              >
                <span className="text-3xl mb-2">⚡</span>
                <span className="font-semibold text-slate-800">Pix</span>
              </button>
              
              <button 
                onClick={() => setPaymentMethod('mercadopago')}
                className={`flex flex-col items-center justify-center p-4 rounded-xl border-2 transition-colors ${
                  paymentMethod === 'mercadopago' ? 'border-blue-600 bg-blue-50' : 'border-slate-200 hover:border-slate-300'
                }`}
              >
                <span className="text-3xl mb-2">💳</span>
                <span className="font-semibold text-slate-800">Mercado Pago</span>
              </button>
            </div>

            {/* Área de Pagamento Específica */}
            <div className="bg-slate-50 rounded-xl p-6 mb-8 text-center border border-slate-200">
              {paymentMethod === 'pix' ? (
                <div>
                  <p className="text-sm text-slate-600 mb-4">Escaneie o QR Code abaixo no app do seu banco:</p>
                  {/* Placeholder de QR Code */}
                  <div className="w-40 h-40 bg-white border border-slate-300 mx-auto flex items-center justify-center rounded-lg mb-4 shadow-sm">
                    <span className="text-slate-400 text-sm">QR Code Mock</span>
                  </div>
                </div>
              ) : (
                <div className="py-8">
                  <p className="text-sm text-slate-600 mb-2">Você será redirecionado para a tela de pagamento do Mercado Pago.</p>
                  <p className="text-xs text-slate-400">(Integração pendente no backend)</p>
                </div>
              )}
            </div>

            <button 
              onClick={handleFinishPayment}
              disabled={isProcessing}
              className="w-full bg-emerald-600 text-white font-bold py-4 rounded-xl hover:bg-emerald-700 transition-colors disabled:opacity-50 disabled:cursor-not-allowed flex justify-center items-center gap-2"
            >
              {isProcessing ? (
                <>
                  <svg className="animate-spin h-5 w-5 text-white" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24"><circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle><path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path></svg>
                  Processando Pagamento...
                </>
              ) : (
                `Simular Pagamento Aprovado`
              )}
            </button>
          </div>
        </div>
      </main>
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