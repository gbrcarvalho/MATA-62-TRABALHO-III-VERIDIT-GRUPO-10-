// apps/web/src/app/records/page.tsx
'use client';

import { useEffect, useState, useCallback } from 'react';
import { useAuth } from '@/contexts/AuthContext';
import { fetchRecords, performCapture } from '@/services/records';
import { Header } from '@/components/Header';
import type { Record } from '@/types/record';

export default function RecordsPage() {
  const { user, loading: authLoading, credits, deductCredit } = useAuth();
  
  // Estados de Dados
  const [records, setRecords] = useState<Record[]>([]);
  const [totalItems, setTotalItems] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  
  // Estados do Modal
  const [selectedRecord, setSelectedRecord] = useState<Record | null>(null);
  
  // Estados do Simulador de Captura
  const [isSimulating, setIsSimulating] = useState(false);
  const [toastMessage, setToastMessage] = useState('');

  // Estados de Filtro e Paginação
  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [currentPage, setCurrentPage] = useState(1);
  const itemsPerPage = 5;

  // Função de carregar os dados (memoizada para evitar loops)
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

  // Função para disparar a captura real e debitar o crédito
  async function handleSimulateCapture() {
    if (credits <= 0) {
      setToastMessage('❌ Saldo insuficiente! Compre mais créditos.');
      setTimeout(() => setToastMessage(''), 3000);
      return;
    }

    setIsSimulating(true);
    setToastMessage('Processando nova captura...');
    
    try {
      // 1. O Gateway e o backend gerenciam o débito (reserva + commit)
      const success = await deductCredit();
      if (!success) throw new Error("Falha ao debitar crédito. Saldo insuficiente.");

      // 2. Executa o fluxo real de captura no backend
      await performCapture();
      
      // 3. Volta para a primeira página e recarrega a lista
      setCurrentPage(1); 
      await loadRecords(); 
      
      setToastMessage('Captura processada com sucesso!');
    } catch (e) {
      setToastMessage(e instanceof Error ? e.message : 'Erro ao processar captura.');
    } finally {
      setIsSimulating(false);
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
            onClick={handleSimulateCapture}
            disabled={isSimulating || loading}
            className="bg-emerald-600 text-white px-4 py-2 rounded-md font-medium hover:bg-emerald-700 transition-colors disabled:opacity-50 flex items-center gap-2 whitespace-nowrap"
          >
            {isSimulating ? 'Processando...' : '📸 Simular Captura (1 🪙)'}
          </button>
        </div>

        {/* BARRA DE FILTROS E BUSCA */}
        <div className="bg-white p-4 rounded-xl shadow-sm border border-slate-200 flex flex-col md:flex-row gap-4">
          <div className="flex-1 relative">
            <span className="absolute left-3 top-2.5 text-slate-400">🔍</span>
            <input 
              type="text" 
              placeholder="Buscar por título ou cliente..."
              value={searchTerm}
              onChange={(e) => { setSearchTerm(e.target.value); setCurrentPage(1); }}
              className="w-full pl-10 pr-4 py-2 border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
          </div>
          <select
            value={statusFilter}
            onChange={(e) => { setStatusFilter(e.target.value); setCurrentPage(1); }}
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

        {/* Lista de Registros */}
        {!error && (
          <div className="space-y-4">
            <div className="bg-white rounded-xl shadow-sm border border-slate-200 divide-y divide-slate-200 min-h-[300px]">
              {loading ? (
                <div className="p-12 text-center text-slate-500 flex items-center justify-center h-full">
                  Buscando registros...
                </div>
              ) : records.length === 0 ? (
                <div className="p-12 text-center text-slate-500 flex flex-col items-center">
                  <span className="text-4xl mb-4">📭</span>
                  <p className="text-lg font-medium">Nenhum registro encontrado.</p>
                  <p className="text-sm mt-1">Tente mudar os filtros de busca ou realize uma nova captura.</p>
                </div>
              ) : (
                records.map(record => (
                  <div 
                    key={record.id} 
                    onClick={() => setSelectedRecord(record)}
                    className="p-6 hover:bg-slate-50 transition-colors cursor-pointer"
                  >
                    <div className="flex justify-between items-start">
                      <div>
                        <h3 className="text-lg font-semibold text-slate-800">{record.title}</h3>
                        <p className="text-slate-600 mt-1">{record.description}</p>
                        {record.clientName && (
                          <p className="text-sm font-medium text-blue-600 mt-2">👤 {record.clientName}</p>
                        )}
                      </div>
                      <span className={`px-3 py-1 rounded-full text-xs font-bold ${
                        record.status === 'ACTIVE' ? 'bg-green-100 text-green-700' : 'bg-yellow-100 text-yellow-700'
                      }`}>
                        {record.status}
                      </span>
                    </div>
                    <p className="text-sm text-slate-400 mt-4">
                      Criado em: {new Date(record.createdAt).toLocaleDateString('pt-BR')}
                    </p>
                  </div>
                ))
              )}
            </div>

            {/* CONTROLES DE PAGINAÇÃO */}
            {!loading && totalItems > 0 && (
              <div className="flex justify-between items-center bg-white p-4 rounded-xl shadow-sm border border-slate-200">
                <span className="text-sm text-slate-500">
                  Mostrando <strong>{((currentPage - 1) * itemsPerPage) + 1}</strong> a <strong>{Math.min(currentPage * itemsPerPage, totalItems)}</strong> de <strong>{totalItems}</strong> registros
                </span>
                <div className="flex gap-2">
                  <button 
                    onClick={() => setCurrentPage(p => Math.max(1, p - 1))}
                    disabled={currentPage === 1}
                    className="px-4 py-2 border border-slate-300 rounded-md text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50 disabled:cursor-not-allowed"
                  >
                    Anterior
                  </button>
                  <button 
                    onClick={() => setCurrentPage(p => Math.min(totalPages, p + 1))}
                    disabled={currentPage === totalPages}
                    className="px-4 py-2 border border-slate-300 rounded-md text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50 disabled:cursor-not-allowed"
                  >
                    Próxima
                  </button>
                </div>
              </div>
            )}
          </div>
        )}
      </main>

      {/* MODAL DE DETALHES DO REGISTRO */}
      {selectedRecord && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm">
          <div className="bg-white rounded-xl shadow-xl w-full max-w-lg overflow-hidden animate-in fade-in zoom-in duration-200">
            <div className="px-6 py-4 border-b border-slate-100 flex justify-between items-center bg-slate-50">
              <h2 className="text-xl font-bold text-slate-800">Detalhes da Captura</h2>
              <button onClick={() => setSelectedRecord(null)} className="text-slate-400 hover:text-slate-700 text-2xl font-bold">&times;</button>
            </div>
            <div className="p-6 space-y-4">
              <div>
                <p className="text-sm font-medium text-slate-500">Título</p>
                <p className="text-lg text-slate-800 font-semibold">{selectedRecord.title}</p>
              </div>
              <div>
                <p className="text-sm font-medium text-slate-500">Descrição</p>
                <p className="text-slate-700">{selectedRecord.description}</p>
              </div>
              {selectedRecord.clientName && (
                <div className="grid grid-cols-2 gap-4 pt-2">
                  <div>
                    <p className="text-sm font-medium text-slate-500">Cliente</p>
                    <p className="text-slate-800">{selectedRecord.clientName}</p>
                  </div>
                  <div>
                    <p className="text-sm font-medium text-slate-500">Número do Processo</p>
                    <p className="text-slate-800">{selectedRecord.caseNumber}</p>
                  </div>
                </div>
              )}
              <div className="pt-2 flex justify-between items-center">
                <div>
                   <p className="text-sm font-medium text-slate-500">Data de Criação</p>
                   <p className="text-slate-800">{new Date(selectedRecord.createdAt).toLocaleString('pt-BR')}</p>
                </div>
                <span className={`px-3 py-1 rounded-full text-xs font-bold ${
                  selectedRecord.status === 'ACTIVE' ? 'bg-green-100 text-green-700' : 'bg-yellow-100 text-yellow-700'
                }`}>
                  {selectedRecord.status}
                </span>
              </div>
            </div>
            <div className="px-6 py-4 bg-slate-50 border-t border-slate-100 flex justify-end">
              <button onClick={() => setSelectedRecord(null)} className="px-4 py-2 bg-slate-200 text-slate-700 font-semibold rounded-md hover:bg-slate-300 transition-colors">
                Fechar
              </button>
            </div>
          </div>
        </div>
      )}

      {/* TOAST DE NOTIFICAÇÃO */}
      {toastMessage && (
        <div className="fixed bottom-8 right-8 bg-slate-800 text-white px-6 py-3 rounded-lg shadow-lg z-50 animate-in slide-in-from-bottom-5">
          {toastMessage}
        </div>
      )}
    </div>
  );
}