// apps/web/src/app/records/page.tsx
'use client';

import { useEffect, useState, useCallback, useRef } from 'react';
import { useAuth } from '@/contexts/AuthContext';
import { fetchRecords } from '@/services/records';
import { captureService, captureErrorMessage, isHttpUrl } from '@/services/capture';
import { Header } from '@/components/Header';
import type { Record } from '@/types/record';

export default function RecordsPage() {
  const { user, loading: authLoading, credits, refreshBalance } = useAuth();
  
  // Estados de Dados
  const [records, setRecords] = useState<Record[]>([]);
  const [totalItems, setTotalItems] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  
  // Estados do Modal de Detalhes
  const [selectedRecord, setSelectedRecord] = useState<Record | null>(null);
  
  // Estados de Filtro e Paginação
  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [currentPage, setCurrentPage] = useState(1);
  const itemsPerPage = 5;

  // 👇 NOVOS ESTADOS PARA O FLUXO DE CAPTURA
  const [isCaptureModalOpen, setIsCaptureModalOpen] = useState(false);
  const [targetUrl, setTargetUrl] = useState('');
  const [targetTitle, setTargetTitle] = useState('');
  const [isCapturing, setIsCapturing] = useState(false);
  const [captureStatus, setCaptureStatus] = useState('');
  const [toastMessage, setToastMessage] = useState('');
  const pollingIntervalRef = useRef<NodeJS.Timeout | null>(null);

  // Função de carregar os dados
  const loadRecords = useCallback(async () => {
    if (!user) return;
    setLoading(true);
    setError('');
    
    try {
      const res = await fetchRecords(user.id, {
        page: currentPage,
        pageSize: itemsPerPage,
        search: searchTerm,
        status: statusFilter
      });
      setRecords(res.data);
      setTotalItems(res.total);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao buscar registros.');
    } finally {
      setLoading(false);
    }
  }, [user, currentPage, searchTerm, statusFilter]);

  useEffect(() => {
    loadRecords();
  }, [loadRecords]);

  // Limpa o polling se o componente for desmontado
  useEffect(() => {
    return () => {
      if (pollingIntervalRef.current) clearInterval(pollingIntervalRef.current);
    };
  }, []);

  function defaultTitleFor(url: string): string {
    try {
      return `${new URL(url).hostname} - ${new Date().toLocaleDateString('pt-BR')}`;
    } catch {
      return '';
    }
  }

  function handleTargetUrlChange(url: string) {
    setTargetUrl(url);
    setTargetTitle(defaultTitleFor(url));
  }

  // 👇 A MÁGICA DO FLUXO DE CAPTURA ACONTECE AQUI
  async function handleStartCapture(e: React.FormEvent) {
    e.preventDefault();
    if (!targetUrl || !targetTitle.trim()) return;

    if (!isHttpUrl(targetUrl)) {
      setToastMessage('❌ Informe uma URL completa começando com http:// ou https://');
      setTimeout(() => setToastMessage(''), 3000);
      return;
    }

    if (credits <= 0) {
      setToastMessage('❌ Saldo insuficiente! Compre mais créditos.');
      setTimeout(() => setToastMessage(''), 3000);
      return;
    }

    setIsCapturing(true);
    setCaptureStatus('Iniciando captura...');

    try {
      // 1. Inicia a captura no backend
      const { id } = await captureService.startCapture(targetUrl, targetTitle.trim());
      setCaptureStatus('Processando captura de tela...');

      // 2. Inicia o Polling (verifica o status a cada 2 segundos, até 60 tentativas)
      const MAX_POLLS = 60;
      let polls = 0;
      pollingIntervalRef.current = setInterval(async () => {
        polls += 1;
        if (polls > MAX_POLLS) {
          clearInterval(pollingIntervalRef.current!);
          setIsCapturing(false);
          setCaptureStatus('');
          setToastMessage('❌ A captura demorou demais. Verifique seus registros mais tarde.');
          setTimeout(() => setToastMessage(''), 3000);
          return;
        }

        try {
          const statusRes = await captureService.getStatus(id);
          
          if (statusRes.status === 'COMPLETED') {
            clearInterval(pollingIntervalRef.current!);
            setCaptureStatus('Finalizando e debitando crédito...');
            
            // 3. Finaliza a captura (efetiva o débito)
            await captureService.completeCapture(id);
            
            // 4. Atualiza a tela
            await refreshBalance();
            setCurrentPage(1);
            await loadRecords();
            
            setIsCapturing(false);
            setIsCaptureModalOpen(false);
            setTargetUrl('');
            setTargetTitle('');
            setToastMessage('✅ Captura realizada com sucesso!');
            setTimeout(() => setToastMessage(''), 3000);
          } 
          else if (statusRes.status === 'INTERRUPTED') {
            clearInterval(pollingIntervalRef.current!);
            setIsCapturing(false);
            setCaptureStatus('');
            setToastMessage('❌ A captura foi interrompida. Verifique a URL e tente novamente.');
            setTimeout(() => setToastMessage(''), 3000);
          }
        } catch (err) {
          clearInterval(pollingIntervalRef.current!);
          setIsCapturing(false);
          setToastMessage(`❌ ${captureErrorMessage(err)}`);
          setTimeout(() => setToastMessage(''), 3000);
        }
      }, 2000);

    } catch (err) {
      setIsCapturing(false);
      setCaptureStatus('');
      void refreshBalance();
      setToastMessage(`❌ ${captureErrorMessage(err)}`);
      setTimeout(() => setToastMessage(''), 3000);
    }
  }

  const totalPages = Math.ceil(totalItems / itemsPerPage);

  if (authLoading) return <p className="text-center mt-10">Carregando...</p>;
  if (!user) return null;

  return (
    <div className="min-h-screen bg-slate-50 relative">
      <Header />

      <main className="max-w-4xl mx-auto p-8 space-y-8">
        
        {/* Cabeçalho da Página */}
        <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
          <div>
            <h1 className="text-3xl font-bold text-slate-800">Meus Registros</h1>
            <p className="text-slate-500 mt-1">Gerencie e pesquise as capturas de tela.</p>
          </div>
          <button 
            onClick={() => setIsCaptureModalOpen(true)}
            disabled={isCapturing}
            className="bg-emerald-600 text-white px-4 py-2 rounded-md font-medium hover:bg-emerald-700 transition-colors disabled:opacity-50 flex items-center gap-2 whitespace-nowrap"
          >
            📸 Nova Captura (1 🪙)
          </button>
        </div>

        {/* BARRA DE FILTROS E BUSCA */}
        <div className="bg-white p-4 rounded-xl shadow-sm border border-slate-200 flex flex-col md:flex-row gap-4">
          <div className="flex-1 relative">
            <span className="absolute left-3 top-2.5 text-slate-400">🔍</span>
            <input 
              type="text" placeholder="Buscar por título ou cliente..."
              value={searchTerm} onChange={(e) => { setSearchTerm(e.target.value); setCurrentPage(1); }}
              className="w-full pl-10 pr-4 py-2 border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
          </div>
          <select
            value={statusFilter} onChange={(e) => { setStatusFilter(e.target.value); setCurrentPage(1); }}
            className="px-4 py-2 border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500 bg-white min-w-[150px]"
          >
            <option value="ALL">Todos os Status</option>
            <option value="ACTIVE">Ativo</option>
            <option value="PENDING">Pendente</option>
          </select>
        </div>

        {error && (
          <div className="p-6 bg-red-50 border border-red-200 rounded-xl text-center">
            <p className="text-red-700 font-medium mb-4">{error}</p>
            <button onClick={loadRecords} className="bg-red-600 text-white px-4 py-2 rounded-md hover:bg-red-700 font-medium text-sm">
              Tentar novamente
            </button>
          </div>
        )}

        {/* Lista de Registros (Mantida como estava) */}
        {!error && (
          <div className="space-y-4">
            <div className="bg-white rounded-xl shadow-sm border border-slate-200 divide-y divide-slate-200 min-h-[300px]">
              {loading ? (
                <div className="p-12 text-center text-slate-500 flex items-center justify-center h-full">Buscando registros...</div>
              ) : records.length === 0 ? (
                <div className="p-12 text-center text-slate-500 flex flex-col items-center">
                  <span className="text-4xl mb-4">📭</span>
                  <p className="text-lg font-medium">Nenhum registro encontrado.</p>
                </div>
              ) : (
                records.map(record => (
                  <div key={record.id} onClick={() => setSelectedRecord(record)} className="p-6 hover:bg-slate-50 transition-colors cursor-pointer">
                    <div className="flex justify-between items-start">
                      <div>
                        <h3 className="text-lg font-semibold text-slate-800">{record.title}</h3>
                        <p className="text-slate-600 mt-1">{record.description}</p>
                      </div>
                      <span className={`px-3 py-1 rounded-full text-xs font-bold ${record.status === 'ACTIVE' ? 'bg-green-100 text-green-700' : 'bg-yellow-100 text-yellow-700'}`}>
                        {record.status}
                      </span>
                    </div>
                    <p className="text-sm text-slate-400 mt-4">Criado em: {new Date(record.createdAt).toLocaleDateString('pt-BR')}</p>
                  </div>
                ))
              )}
            </div>
            {/* Paginação... */}
          </div>
        )}
      </main>

      {/* 👇 MODAL DE NOVA CAPTURA */}
      {isCaptureModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm">
          <div className="bg-white rounded-xl shadow-xl w-full max-w-md overflow-hidden animate-in fade-in zoom-in duration-200">
            <div className="px-6 py-4 border-b border-slate-100 flex justify-between items-center bg-slate-50">
              <h2 className="text-xl font-bold text-slate-800">Nova Captura de Tela</h2>
              {!isCapturing && (
                <button onClick={() => setIsCaptureModalOpen(false)} className="text-slate-400 hover:text-slate-700 text-2xl font-bold">&times;</button>
              )}
            </div>
            <div className="p-6">
              {isCapturing ? (
                <div className="text-center py-8">
                  <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-emerald-600 mx-auto mb-4"></div>
                  <p className="text-lg font-medium text-slate-700">{captureStatus}</p>
                  <p className="text-sm text-slate-500 mt-2">Não feche esta janela.</p>
                </div>
              ) : (
                <form onSubmit={handleStartCapture}>
                  <label className="block text-sm font-medium text-slate-700 mb-2">URL do site para capturar</label>
                  <input 
                    type="url" 
                    placeholder="https://www.exemplo.com.br" 
                    value={targetUrl}
                    onChange={(e) => handleTargetUrlChange(e.target.value)}
                    required
                    className="w-full px-4 py-2 border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-emerald-500 mb-6"
                  />
                  <label className="block text-sm font-medium text-slate-700 mb-2">Título do registro</label>
                  <input
                    type="text"
                    value={targetTitle}
                    onChange={(e) => setTargetTitle(e.target.value)}
                    maxLength={200}
                    required
                    className="w-full px-4 py-2 border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-emerald-500 mb-6"
                  />
                  <div className="bg-amber-50 border border-amber-200 text-amber-800 p-3 rounded-md text-sm mb-6 flex gap-2">
                    <span>⚠️</span>
                    <p>Esta ação consumirá <strong>1 crédito</strong> do seu saldo atual ({credits} disponíveis).</p>
                  </div>
                  <button 
                    type="submit" 
                    disabled={!targetUrl || !targetTitle.trim()}
                    className="w-full bg-emerald-600 text-white font-bold py-3 rounded-xl hover:bg-emerald-700 transition-colors disabled:opacity-50"
                  >
                    Iniciar Captura
                  </button>
                </form>
              )}
            </div>
          </div>
        </div>
      )}

      {/* MODAL DE DETALHES DO REGISTRO (Mantido como estava) */}
      {/* ... */}

      {/* TOAST */}
      {toastMessage && (
        <div className="fixed bottom-8 right-8 bg-slate-800 text-white px-6 py-3 rounded-lg shadow-lg z-50 animate-in slide-in-from-bottom-5">
          {toastMessage}
        </div>
      )}
    </div>
  );
}