// apps/web/src/app/credits/checkout/page.tsx
'use client';

import { useEffect, useState, Suspense } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import Link from 'next/link';
import { useAuth } from '@/contexts/AuthContext';
import { Header } from '@/components/Header';
import {
  creditsService,
  type BillingData,
  type CreatePurchaseResponse,
  type CreditPackage,
  type PaymentProvider,
} from '@/services/credits';

const currencyFormatter = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });

const emptyBilling: BillingData = {
  fullName: '',
  email: '',
  phone: '',
  cpf: '',
  zipCode: '',
  address: '',
  number: '',
  complement: '',
  neighborhood: '',
  city: '',
  state: '',
};

function onlyDigits(value: string, max: number) {
  return value.replace(/\D/g, '').slice(0, max);
}

function CheckoutForm() {
  const { user, refreshBalance } = useAuth();
  const router = useRouter();
  const searchParams = useSearchParams();
  const packageId = searchParams.get('packageId') ?? '';

  const [pkg, setPkg] = useState<CreditPackage | null>(null);
  const [loadingPackage, setLoadingPackage] = useState(true);
  const [packageError, setPackageError] = useState(false);

  const [paymentMethod, setPaymentMethod] = useState<PaymentProvider>('pix');
  const [isProcessing, setIsProcessing] = useState(false);
  const [error, setError] = useState('');
  const [purchase, setPurchase] = useState<CreatePurchaseResponse | null>(null);
  const [purchaseStatus, setPurchaseStatus] = useState('PENDING');
  const [copied, setCopied] = useState(false);

  const [billingData, setBillingData] = useState<BillingData>(emptyBilling);

  useEffect(() => {
    async function loadPackage() {
      try {
        const packages = await creditsService.getPackages();
        setPkg(packages.find((p) => p.id === packageId) ?? null);
      } catch (err) {
        console.error('Erro ao buscar pacote:', err);
        setPackageError(true);
      } finally {
        setLoadingPackage(false);
      }
    }

    if (user) {
      loadPackage();
    }
  }, [user, packageId]);

  useEffect(() => {
    if (user) {
      setBillingData((prev) => ({
        ...prev,
        fullName: prev.fullName || user.name || '',
        email: prev.email || user.email || '',
      }));
    }
  }, [user]);

  useEffect(() => {
    if (!purchase || purchaseStatus !== 'PENDING') return;

    const interval = setInterval(async () => {
      try {
        const purchases = await creditsService.listPurchases();
        const current = purchases.find((p) => p.id === purchase.id);
        if (current) setPurchaseStatus(current.status);
      } catch (err) {
        console.warn('Não foi possível consultar o status da compra.', err);
      }
    }, 3000);

    return () => clearInterval(interval);
  }, [purchase, purchaseStatus]);

  useEffect(() => {
    if (purchaseStatus !== 'PAID') return;

    refreshBalance();
    const timeout = setTimeout(() => router.push('/dashboard?payment=success'), 3000);

    return () => clearTimeout(timeout);
  }, [purchaseStatus, refreshBalance, router]);

  if (!user) return null;

  function updateBilling(field: keyof BillingData, value: string) {
    setBillingData((prev) => ({ ...prev, [field]: value }));
  }

  async function handleFinishPayment(e: React.FormEvent) {
    e.preventDefault();
    if (!pkg) return;

    setError('');
    setIsProcessing(true);

    try {
      const result = await creditsService.createPurchase(pkg.id, paymentMethod, billingData);
      setPurchase(result);
      setPurchaseStatus(result.status);
    } catch (err) {
      console.error('Erro ao criar compra:', err);
      setError('Não foi possível iniciar o pagamento. Verifique os dados e tente novamente.');
    } finally {
      setIsProcessing(false);
    }
  }

  async function copyPixKey(key: string) {
    await navigator.clipboard.writeText(key);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }

  function renderPayment(result: CreatePurchaseResponse) {
    return (
      <div className="max-w-xl mx-auto bg-white rounded-2xl shadow-sm border border-slate-200 p-8 text-center">
        <div className="w-16 h-16 bg-amber-100 text-amber-600 rounded-full flex items-center justify-center mx-auto mb-6 text-3xl">
          ⏳
        </div>
        <h2 className="text-2xl font-bold text-slate-800 mb-2">Aguardando pagamento</h2>
        <p className="text-slate-600 mb-6">
          Os créditos serão liberados assim que o pagamento for confirmado.
        </p>

        {result.paymentProvider === 'pix' && (
          <div className="space-y-4">
            {result.qrCode && (
              <img src={result.qrCode} alt="QR Code do Pix" className="w-56 h-56 mx-auto" />
            )}
            {result.pixKey && (
              <div className="bg-slate-50 border border-slate-200 p-4 rounded-xl">
                <p className="text-xs text-slate-500 mb-1">Chave Pix</p>
                <p className="font-mono text-sm break-all text-slate-800 mb-3">{result.pixKey}</p>
                <button
                  type="button"
                  onClick={() => copyPixKey(result.pixKey!)}
                  className="px-4 py-2 bg-slate-200 text-slate-700 font-semibold rounded-md hover:bg-slate-300 transition-colors"
                >
                  {copied ? 'Copiado!' : 'Copiar chave'}
                </button>
              </div>
            )}
          </div>
        )}

        {result.paymentProvider === 'mercadopago' && result.checkoutUrl && (
          <a
            href={result.checkoutUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-block w-full bg-blue-600 text-white font-bold py-3 rounded-xl hover:bg-blue-700 transition-colors"
          >
            Ir para o pagamento no Mercado Pago
          </a>
        )}

        <div className="mt-8">
          <Link href="/credits/history" className="text-blue-600 hover:underline text-sm font-medium">
            Acompanhar no extrato de créditos
          </Link>
        </div>
      </div>
    );
  }

  function renderBody() {
    if (loadingPackage) {
      return <p className="text-center text-lg text-slate-500">Carregando pacote...</p>;
    }

    if (packageError || !pkg) {
      return (
        <div className="max-w-xl mx-auto bg-white rounded-2xl shadow-sm border border-red-200 p-8 text-center text-red-700">
          <p className="text-lg">Pacote não encontrado. Escolha um pacote na página de compra.</p>
        </div>
      );
    }

    if (purchase && purchaseStatus === 'PAID') {
      return (
        <div className="max-w-xl mx-auto bg-white rounded-2xl shadow-sm border border-green-200 p-8 text-center">
          <div className="w-16 h-16 bg-green-100 text-green-600 rounded-full flex items-center justify-center mx-auto mb-6 text-3xl">
            ✓
          </div>
          <h2 className="text-2xl font-bold text-slate-800 mb-2">Pagamento confirmado!</h2>
          <p className="text-slate-600 mb-6">
            {pkg.credits} créditos foram adicionados à sua conta.
          </p>
          <p className="text-sm text-slate-500 mb-6">Redirecionando para o dashboard...</p>
          <Link
            href="/dashboard?payment=success"
            className="inline-block w-full bg-blue-600 text-white font-bold py-3 rounded-xl hover:bg-blue-700 transition-colors"
          >
            Ir agora
          </Link>
        </div>
      );
    }

    if (purchase && (purchaseStatus === 'CANCELLED' || purchaseStatus === 'EXPIRED')) {
      return (
        <div className="max-w-xl mx-auto bg-white rounded-2xl shadow-sm border border-red-200 p-8 text-center text-red-700">
          <p className="text-lg mb-6">
            {purchaseStatus === 'EXPIRED' ? 'Esta cobrança expirou sem pagamento.' : 'Esta compra foi cancelada.'}
          </p>
          <Link href="/credits" className="text-blue-600 hover:underline text-sm font-medium">
            Escolher outro pacote
          </Link>
        </div>
      );
    }

    if (purchase) {
      return renderPayment(purchase);
    }

    return (
      <form onSubmit={handleFinishPayment} className="grid grid-cols-1 lg:grid-cols-3 gap-8">
        
        <div className="lg:col-span-2 space-y-6">
          <div className="bg-white rounded-2xl shadow-sm border border-slate-200 p-8">
            <h2 className="text-xl font-bold text-slate-800 mb-6 flex items-center gap-2">
              🧾 Dados de Faturamento
            </h2>
            
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="md:col-span-2">
                <label className="block text-sm font-medium text-slate-700 mb-1">Nome completo</label>
                <input required type="text" value={billingData.fullName} onChange={e => updateBilling('fullName', e.target.value)}
                  className="w-full px-4 py-2 border border-slate-300 rounded-md focus:ring-2 focus:ring-blue-500" />
              </div>

              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">CPF</label>
                <input required type="text" inputMode="numeric" placeholder="00000000000" value={billingData.cpf}
                  onChange={e => updateBilling('cpf', onlyDigits(e.target.value, 11))}
                  className="w-full px-4 py-2 border border-slate-300 rounded-md focus:ring-2 focus:ring-blue-500" />
              </div>

              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">Telefone</label>
                <input required type="tel" inputMode="numeric" placeholder="DDD + número" value={billingData.phone}
                  onChange={e => updateBilling('phone', onlyDigits(e.target.value, 11))}
                  className="w-full px-4 py-2 border border-slate-300 rounded-md focus:ring-2 focus:ring-blue-500" />
              </div>

              <div className="md:col-span-2">
                <label className="block text-sm font-medium text-slate-700 mb-1">E-mail para nota</label>
                <input required type="email" value={billingData.email} onChange={e => updateBilling('email', e.target.value)}
                  className="w-full px-4 py-2 border border-slate-300 rounded-md focus:ring-2 focus:ring-blue-500" />
              </div>

              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">CEP</label>
                <input required type="text" inputMode="numeric" placeholder="00000000" value={billingData.zipCode}
                  onChange={e => updateBilling('zipCode', onlyDigits(e.target.value, 8))}
                  className="w-full px-4 py-2 border border-slate-300 rounded-md focus:ring-2 focus:ring-blue-500" />
              </div>

              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">Estado (UF)</label>
                <input required type="text" maxLength={2} placeholder="SP" value={billingData.state} onChange={e => updateBilling('state', e.target.value.toUpperCase())}
                  className="w-full px-4 py-2 border border-slate-300 rounded-md focus:ring-2 focus:ring-blue-500" />
              </div>

              <div className="md:col-span-2">
                <label className="block text-sm font-medium text-slate-700 mb-1">Endereço (rua)</label>
                <input required type="text" placeholder="Rua, avenida..." value={billingData.address} onChange={e => updateBilling('address', e.target.value)}
                  className="w-full px-4 py-2 border border-slate-300 rounded-md focus:ring-2 focus:ring-blue-500" />
              </div>

              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">Número</label>
                <input required type="text" value={billingData.number} onChange={e => updateBilling('number', e.target.value)}
                  className="w-full px-4 py-2 border border-slate-300 rounded-md focus:ring-2 focus:ring-blue-500" />
              </div>

              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">Complemento (opcional)</label>
                <input type="text" value={billingData.complement} onChange={e => updateBilling('complement', e.target.value)}
                  className="w-full px-4 py-2 border border-slate-300 rounded-md focus:ring-2 focus:ring-blue-500" />
              </div>

              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">Bairro</label>
                <input required type="text" value={billingData.neighborhood} onChange={e => updateBilling('neighborhood', e.target.value)}
                  className="w-full px-4 py-2 border border-slate-300 rounded-md focus:ring-2 focus:ring-blue-500" />
              </div>

              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">Cidade</label>
                <input required type="text" value={billingData.city} onChange={e => updateBilling('city', e.target.value)}
                  className="w-full px-4 py-2 border border-slate-300 rounded-md focus:ring-2 focus:ring-blue-500" />
              </div>
            </div>
          </div>
        </div>

        <div className="space-y-6">
          <div className="bg-white rounded-2xl shadow-sm border border-slate-200 p-8">
            <h2 className="text-xl font-bold text-slate-800 mb-6 border-b border-slate-100 pb-4">Resumo</h2>
            
            <div className="flex justify-between items-center mb-4">
              <span className="text-slate-600">Pacote</span>
              <span className="font-bold text-slate-800">{pkg.name} · {pkg.credits} 🪙</span>
            </div>
            <div className="flex justify-between items-center mb-6">
              <span className="text-slate-600">Total</span>
              <span className="text-2xl font-extrabold text-blue-600">{currencyFormatter.format(pkg.priceInCents / 100)}</span>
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

            {error && (
              <div className="mb-4 p-3 bg-red-100 text-red-700 rounded-lg border border-red-200 text-sm">
                {error}
              </div>
            )}

            <button type="submit" disabled={isProcessing}
              className="w-full bg-emerald-600 text-white font-bold py-3 rounded-xl hover:bg-emerald-700 transition-colors disabled:opacity-50 flex justify-center items-center gap-2">
              {isProcessing ? 'Processando...' : 'Continuar para pagamento'}
            </button>
          </div>
        </div>
      </form>
    );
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

        {renderBody()}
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
