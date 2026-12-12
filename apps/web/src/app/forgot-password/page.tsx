// apps/web/src/app/forgot-password/page.tsx
'use client';

import { useState } from 'react';
import Link from 'next/link';
import { AuthLayout } from '@/components/AuthLayout';
import { authService } from '@/services/auth';

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState('');
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    setMessage('');
    setLoading(true);

    try {
      const res = await authService.forgotPassword(email);
      setMessage(res.message);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao solicitar recuperação.');
    } finally {
      setLoading(false);
    }
  }

  return (
    <AuthLayout title="Recuperar Senha">
      {message && (
        <div className="p-4 bg-green-50 border border-green-200 rounded-md text-sm text-green-800 mb-4">
          <p className="font-medium">{message}</p>
          <p className="text-xs mt-2 text-green-600">
            Verifique sua caixa de entrada e a pasta de spam. O link expira em 1 hora.
          </p>
        </div>
      )}

      {error && (
        <div className="p-3 bg-red-100 text-red-700 rounded-md text-sm mb-4">
          {error}
        </div>
      )}

      <p className="text-sm text-slate-600 text-center mb-4">
        Digite seu e-mail cadastrado e enviaremos um link para redefinir sua senha.
      </p>

      <form onSubmit={handleSubmit} className="space-y-4">
        <div>
          <label className="block text-sm font-medium text-slate-700 mb-1">E-mail</label>
          <input 
            type="email" 
            placeholder="seu@email.com" 
            value={email}
            onChange={e => setEmail(e.target.value)} 
            required 
            className="w-full px-4 py-2 border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500" 
          />
        </div>
        
        <button 
          type="submit" 
          disabled={loading}
          className="w-full bg-blue-600 text-white font-semibold py-2 px-4 rounded-md hover:bg-blue-700 transition-colors disabled:opacity-50"
        >
          {loading ? 'Enviando...' : 'Enviar link de recuperação'}
        </button>
      </form>

      <p className="text-center text-sm text-slate-600 mt-6 border-t border-slate-100 pt-4">
        Lembrou a senha? <Link href="/login" className="text-blue-600 font-semibold hover:underline">Voltar ao Login</Link>
      </p>
    </AuthLayout>
  );
}