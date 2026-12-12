// apps/web/src/app/profile/edit/page.tsx
'use client';

import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { useAuth } from '@/contexts/AuthContext';
import { Header } from '@/components/Header';

export default function EditProfilePage() {
  const { user, updateUser } = useAuth();
  const router = useRouter();

  const [name, setName] = useState('');
  const [oab, setOab] = useState('');
  const [loading, setLoading] = useState(false);
  const [success, setSuccess] = useState(false);

  // Preenche o formulário com os dados atuais do usuário
  useEffect(() => {
    if (user) {
      setName(user.name);
      setOab(user.oab || '');
    }
  }, [user]);

  if (!user) return null;

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    
    // Simula o tempo de resposta de uma chamada de API (PUT /accounts/me)
    setTimeout(() => {
      updateUser({ name, oab: oab || null }); // Atualiza no contexto e localStorage
      setLoading(false);
      setSuccess(true);
      
      // Redireciona de volta para o perfil após 1.5 segundos
      setTimeout(() => router.push('/profile'), 1500);
    }, 1000);
  }

  return (
    <div className="min-h-screen bg-slate-50">
      <Header />

      <main className="max-w-2xl mx-auto px-4 py-10">
        <div className="mb-6 flex items-center justify-between">
          <div>
            <h1 className="text-3xl font-bold text-slate-800">Editar Perfil</h1>
            <p className="text-slate-500 mt-1">Atualize suas informações cadastrais.</p>
          </div>
          <Link href="/profile" className="text-blue-600 hover:underline font-medium text-sm">
            Cancelar
          </Link>
        </div>

        <div className="bg-white rounded-xl shadow-sm border border-slate-200 p-8">
          {success && (
            <div className="mb-6 p-4 bg-green-50 border border-green-200 text-green-800 rounded-lg flex items-center gap-3">
              <span className="text-xl">✅</span>
              <p className="font-medium">Perfil atualizado com sucesso! Redirecionando...</p>
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-6">
            
            {/* Campo de Email (Desabilitado, pois normalmente exige fluxo próprio de troca) */}
            <div>
              <label className="block text-sm font-medium text-slate-500 mb-1">E-mail</label>
              <input 
                type="email" 
                value={user.email} 
                disabled 
                className="w-full px-4 py-2 border border-slate-200 rounded-md bg-slate-50 text-slate-500 cursor-not-allowed" 
              />
              <p className="text-xs text-slate-400 mt-1">O e-mail não pode ser alterado.</p>
            </div>

            {/* Campo Nome */}
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">Nome Completo</label>
              <input 
                type="text" 
                value={name}
                onChange={e => setName(e.target.value)}
                required 
                className="w-full px-4 py-2 border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500" 
              />
            </div>

            {/* Campo OAB (Só se for Advogado) */}
            {(user.type === 1 || user.type === 'LAWYER') && (
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">Número da OAB</label>
                <input 
                  type="text" 
                  placeholder="Ex: 123456"
                  value={oab}
                  onChange={e => setOab(e.target.value)}
                  className="w-full px-4 py-2 border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500" 
                />
              </div>
            )}

            <div className="pt-4 flex justify-end gap-3 border-t border-slate-100">
              <Link 
                href="/profile"
                className="px-6 py-2 border border-slate-300 text-slate-700 font-semibold rounded-md hover:bg-slate-50 transition-colors"
              >
                Cancelar
              </Link>
              <button 
                type="submit" 
                disabled={loading}
                className="px-6 py-2 bg-blue-600 text-white font-semibold rounded-md hover:bg-blue-700 transition-colors disabled:opacity-50"
              >
                {loading ? 'Salvando...' : 'Salvar Alterações'}
              </button>
            </div>

          </form>
        </div>
      </main>
    </div>
  );
}