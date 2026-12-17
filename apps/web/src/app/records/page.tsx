// apps/web/src/app/records/page.tsx
'use client';

import { useEffect, useState, useCallback, useRef } from 'react';
import { useRouter } from 'next/navigation';
import { useAuth } from '@/contexts/AuthContext';
import { ApiError } from '@/lib/api';
import { fetchRecords, fetchRecordDetail, RECORD_STATUS_LABEL } from '@/services/records';
import {
  captureService,
  captureErrorMessage,
  isHttpUrl,
  type CaptureResponse,
} from '@/services/capture';
import { Header } from '@/components/Header';
import { RECORD_STATUS, type Record as RecordItem, type RecordStatus } from '@/types/record';

const ITEMS_PER_PAGE = 5;

const STATUS_FILTERS: { value: RecordStatus | 'ALL'; label: string }[] = [
  { value: 'ALL', label: 'Todos' },
  { value: RECORD_STATUS.IN_PROGRESS, label: RECORD_STATUS_LABEL[RECORD_STATUS.IN_PROGRESS] },
  { value: RECORD_STATUS.COMPLETED, label: RECORD_STATUS_LABEL[RECORD_STATUS.COMPLETED] },
  { value: RECORD_STATUS.FAILED, label: RECORD_STATUS_LABEL[RECORD_STATUS.FAILED] },
];

const STATUS_BADGE: Record<RecordStatus, string> = {
  [RECORD_STATUS.IN_PROGRESS]: 'bg-yellow-100 text-yellow-700',
  [RECORD_STATUS.COMPLETED]: 'bg-green-100 text-green-700',
  [RECORD_STATUS.FAILED]: 'bg-red-100 text-red-700',
};

type LoadedArtifact = {
  name: string;
  mimeType: string;
  url: string;
};

function formatDateTime(value: string): string {
  if (!value) return '—';

  const date = new Date(value);

  return isNaN(date.getTime()) ? '—' : date.toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' });
}

function formatMs(ms: number): string {
  const totalSeconds = Math.max(0, Math.floor(ms / 1000));
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
}

function defaultTitleFor(url: string): string {
  try {
    return `${new URL(url).hostname} - ${new Date().toLocaleDateString('pt-BR')}`;
  } catch {
    return '';
  }
}

export default function RecordsPage() {
  const router = useRouter();
  const { user, loading: authLoading, credits } = useAuth();

  // Estados de Dados
  const [records, setRecords] = useState<RecordItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  // Estados do Modal de Detalhes
  const [selectedRecord, setSelectedRecord] = useState<RecordItem | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailError, setDetailError] = useState('');
  const [detailCapture, setDetailCapture] = useState<CaptureResponse | null>(null);
  const [artifacts, setArtifacts] = useState<LoadedArtifact[]>([]);
  const [artifactsLoading, setArtifactsLoading] = useState(false);
  const [artifactsError, setArtifactsError] = useState('');
  const artifactUrlsRef = useRef<string[]>([]);
  const openRequestRef = useRef(0);

  // Estados de Filtro e Paginação (feitos no front sobre a lista completa)
  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState<RecordStatus | 'ALL'>('ALL');
  const [currentPage, setCurrentPage] = useState(1);

  // Estados do fluxo de criação do registro
  const [isCaptureModalOpen, setIsCaptureModalOpen] = useState(false);
  const [targetUrl, setTargetUrl] = useState('');
  const [targetTitle, setTargetTitle] = useState('');
  const [isCreating, setIsCreating] = useState(false);
  const [toastMessage, setToastMessage] = useState('');

  // Carrega todos os registros do usuário; busca, status e paginação são locais
  const loadRecords = useCallback(async () => {
    if (!user) return;
    setLoading(true);
    setError('');

    try {
      const res = await fetchRecords({ page: 1, pageSize: 1000 });
      setRecords(res.data);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao buscar registros.');
    } finally {
      setLoading(false);
    }
  }, [user]);

  useEffect(() => {
    loadRecords();
  }, [loadRecords]);

  const revokeArtifacts = useCallback(() => {
    for (const url of artifactUrlsRef.current) URL.revokeObjectURL(url);
    artifactUrlsRef.current = [];
  }, []);

  useEffect(() => {
    return () => revokeArtifacts();
  }, [revokeArtifacts]);

  async function openRecord(record: RecordItem) {
    const requestId = openRequestRef.current + 1;
    openRequestRef.current = requestId;

    revokeArtifacts();
    setSelectedRecord(record);
    setDetailError('');
    setDetailCapture(null);
    setArtifacts([]);
    setArtifactsError('');
    setDetailLoading(true);
    setArtifactsLoading(true);

    try {
      const [detail, capture] = await Promise.all([
        fetchRecordDetail(record.id),
        captureService.getCapture(record.id).catch(() => null),
      ]);

      if (openRequestRef.current !== requestId) return;

      setSelectedRecord(detail);
      setDetailCapture(capture);

      if (capture && capture.artifacts.length > 0) {
        const loaded = await Promise.all(
          capture.artifacts.map(async (artifact) => {
            const blob = await captureService.getArtifactBlob(record.id, artifact.name);
            return {
              name: artifact.name,
              mimeType: artifact.mimeType,
              url: URL.createObjectURL(blob),
            };
          }),
        );

        if (openRequestRef.current !== requestId) {
          for (const item of loaded) URL.revokeObjectURL(item.url);
          return;
        }

        artifactUrlsRef.current = loaded.map((item) => item.url);
        setArtifacts(loaded);
      } else if (capture) {
        setArtifactsError('Nenhum artefato disponível para este registro.');
      } else {
        setArtifactsError('Artefatos indisponíveis para este registro.');
      }
    } catch (err) {
      if (openRequestRef.current !== requestId) return;
      setDetailError(
        err instanceof ApiError && err.status === 404
          ? 'Registro não encontrado.'
          : 'Não foi possível carregar o registro.',
      );
    } finally {
      if (openRequestRef.current === requestId) {
        setDetailLoading(false);
        setArtifactsLoading(false);
      }
    }
  }

  function closeRecord() {
    openRequestRef.current += 1;
    revokeArtifacts();
    setSelectedRecord(null);
    setDetailCapture(null);
    setArtifacts([]);
    setArtifactsError('');
    setDetailError('');
    setDetailLoading(false);
    setArtifactsLoading(false);
  }

  function handleTargetUrlChange(url: string) {
    setTargetUrl(url);
    setTargetTitle(defaultTitleFor(url));
  }

  async function handleCreateRecord(e: React.FormEvent) {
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

    setIsCreating(true);

    try {
      const { id } = await captureService.startCapture(targetUrl, targetTitle.trim());

      setIsCreating(false);
      setIsCaptureModalOpen(false);
      setTargetUrl('');
      setTargetTitle('');
      router.push(`/records/${encodeURIComponent(id)}/gravacao`);
    } catch (err) {
      setIsCreating(false);
      setToastMessage(`❌ ${captureErrorMessage(err)}`);
      setTimeout(() => setToastMessage(''), 3000);
    }
  }

  const term = searchTerm.trim().toLowerCase();
  const filteredRecords = records.filter(
    (record) =>
      (statusFilter === 'ALL' || record.status === statusFilter) &&
      record.title.toLowerCase().includes(term),
  );
  const totalPages = Math.max(1, Math.ceil(filteredRecords.length / ITEMS_PER_PAGE));
  const page = Math.min(currentPage, totalPages);
  const pageRecords = filteredRecords.slice((page - 1) * ITEMS_PER_PAGE, page * ITEMS_PER_PAGE);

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
            <p className="text-slate-500 mt-1">Gerencie e pesquise os registros realizados.</p>
          </div>
          <button
            onClick={() => setIsCaptureModalOpen(true)}
            disabled={isCreating}
            className="bg-emerald-600 text-white px-4 py-2 rounded-md font-medium hover:bg-emerald-700 transition-colors disabled:opacity-50 flex items-center gap-2 whitespace-nowrap"
          >
            🎥 Novo Registro (1 🪙)
          </button>
        </div>

        {/* BARRA DE BUSCA E FILTROS DE STATUS */}
        <div className="bg-white p-4 rounded-xl shadow-sm border border-slate-200 space-y-4">
          <div className="relative">
            <span className="absolute left-3 top-2.5 text-slate-400">🔍</span>
            <input
              type="text" placeholder="Buscar por título..."
              value={searchTerm} onChange={(e) => { setSearchTerm(e.target.value); setCurrentPage(1); }}
              className="w-full pl-10 pr-4 py-2 border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
          </div>
          <div className="flex flex-wrap gap-2">
            {STATUS_FILTERS.map((option) => (
              <button
                key={option.label}
                onClick={() => { setStatusFilter(option.value); setCurrentPage(1); }}
                className={`px-3 py-1 rounded-full text-sm font-medium border transition-colors ${
                  statusFilter === option.value
                    ? 'bg-slate-800 text-white border-slate-800'
                    : 'bg-white text-slate-600 border-slate-300 hover:bg-slate-100'
                }`}
              >
                {option.label}
              </button>
            ))}
          </div>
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
                <div className="p-12 text-center text-slate-500 flex items-center justify-center h-full">Buscando registros...</div>
              ) : pageRecords.length === 0 ? (
                <div className="p-12 text-center text-slate-500 flex flex-col items-center">
                  <span className="text-4xl mb-4">📭</span>
                  <p className="text-lg font-medium">Nenhum registro encontrado.</p>
                </div>
              ) : (
                pageRecords.map(record => (
                  <div key={record.id} onClick={() => openRecord(record)} className="p-6 hover:bg-slate-50 transition-colors cursor-pointer">
                    <div className="flex justify-between items-start gap-4">
                      <h3 className="text-lg font-semibold text-slate-800">{record.title}</h3>
                      <span className={`px-3 py-1 rounded-full text-xs font-bold whitespace-nowrap ${STATUS_BADGE[record.status]}`}>
                        {RECORD_STATUS_LABEL[record.status]}
                      </span>
                    </div>
                    <p className="text-sm text-slate-400 mt-4">Criado em: {formatDateTime(record.startedAt)}</p>
                    {record.status === RECORD_STATUS.IN_PROGRESS && (
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          router.push(`/records/${encodeURIComponent(record.id)}/gravacao`);
                        }}
                        className="mt-3 text-sm text-blue-600 hover:text-blue-800 font-medium"
                      >
                        Retomar sessão de gravação
                      </button>
                    )}
                  </div>
                ))
              )}
            </div>

            {/* PAGINAÇÃO */}
            {!loading && filteredRecords.length > 0 && (
              <div className="flex items-center justify-between">
                <button
                  onClick={() => setCurrentPage(page - 1)}
                  disabled={page <= 1}
                  aria-label="Página anterior"
                  className="px-4 py-2 rounded-md bg-white border border-slate-300 text-slate-700 hover:bg-slate-100 disabled:opacity-40"
                >
                  ←
                </button>
                <span className="text-sm text-slate-600">Página {page} de {totalPages}</span>
                <button
                  onClick={() => setCurrentPage(page + 1)}
                  disabled={page >= totalPages}
                  aria-label="Próxima página"
                  className="px-4 py-2 rounded-md bg-white border border-slate-300 text-slate-700 hover:bg-slate-100 disabled:opacity-40"
                >
                  →
                </button>
              </div>
            )}
          </div>
        )}
      </main>

      {/* MODAL DE NOVO REGISTRO */}
      {isCaptureModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm">
          <div className="bg-white rounded-xl shadow-xl w-full max-w-md overflow-hidden animate-in fade-in zoom-in duration-200">
            <div className="px-6 py-4 border-b border-slate-100 flex justify-between items-center bg-slate-50">
              <h2 className="text-xl font-bold text-slate-800">Novo Registro</h2>
              {!isCreating && (
                <button onClick={() => setIsCaptureModalOpen(false)} className="text-slate-400 hover:text-slate-700 text-2xl font-bold">&times;</button>
              )}
            </div>
            <div className="p-6">
              {isCreating ? (
                <div className="text-center py-8">
                  <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-emerald-600 mx-auto mb-4"></div>
                  <p className="text-lg font-medium text-slate-700">Reservando crédito e abrindo a sessão...</p>
                </div>
              ) : (
                <form onSubmit={handleCreateRecord}>
                  <label className="block text-sm font-medium text-slate-700 mb-2">URL do site para registrar</label>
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
                    <p>O crédito será reservado agora e debitado ao concluir. Você terá até 10 minutos de sessão para interagir, tirar capturas de tela e gravar. Saldo atual: <strong>{credits}</strong>.</p>
                  </div>
                  <button
                    type="submit"
                    disabled={!targetUrl || !targetTitle.trim()}
                    className="w-full bg-emerald-600 text-white font-bold py-3 rounded-xl hover:bg-emerald-700 transition-colors disabled:opacity-50"
                  >
                    Abrir sessão de gravação
                  </button>
                </form>
              )}
            </div>
          </div>
        </div>
      )}

      {/* MODAL DE DETALHES DO REGISTRO */}
      {selectedRecord && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm">
          <div className="bg-white rounded-xl shadow-xl w-full max-w-3xl max-h-[90vh] overflow-y-auto">
            <div className="px-6 py-4 border-b border-slate-100 flex justify-between items-center bg-slate-50 sticky top-0">
              <h2 className="text-xl font-bold text-slate-800 truncate">{selectedRecord.title}</h2>
              <button onClick={closeRecord} className="text-slate-400 hover:text-slate-700 text-2xl font-bold">&times;</button>
            </div>

            <div className="p-6 space-y-4">
              {detailLoading ? (
                <p className="text-center text-slate-500 py-8">Carregando detalhes...</p>
              ) : detailError ? (
                <p className="text-center text-red-700 py-8">{detailError}</p>
              ) : (
                <>
                  <dl className="grid grid-cols-2 gap-4 text-sm">
                    <div>
                      <dt className="text-slate-500">Status</dt>
                      <dd>
                        <span className={`px-3 py-1 rounded-full text-xs font-bold ${STATUS_BADGE[selectedRecord.status]}`}>
                          {RECORD_STATUS_LABEL[selectedRecord.status]}
                        </span>
                      </dd>
                    </div>
                    <div>
                      <dt className="text-slate-500">Início</dt>
                      <dd className="text-slate-800">{formatDateTime(selectedRecord.startedAt)}</dd>
                    </div>
                    <div>
                      <dt className="text-slate-500">Fim</dt>
                      <dd className="text-slate-800">
                        {selectedRecord.finishedAt ? formatDateTime(selectedRecord.finishedAt) : 'Em andamento'}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-slate-500">Imagens / vídeos</dt>
                      <dd className="text-slate-800">{selectedRecord.nOfImages ?? 0} / {selectedRecord.nOfVideos ?? 0}</dd>
                    </div>
                  </dl>

                  {detailCapture?.videoMarkers && (
                    <p className="text-sm text-slate-600">
                      Trecho marcado no vídeo:{' '}
                      <strong>{formatMs(detailCapture.videoMarkers.startMs)}</strong>
                      {detailCapture.videoMarkers.endMs !== undefined
                        ? ` até ${formatMs(detailCapture.videoMarkers.endMs)}`
                        : ' (em andamento)'}
                    </p>
                  )}

                  {artifactsLoading ? (
                    <p className="text-center text-slate-500 py-8">Carregando artefatos...</p>
                  ) : artifactsError ? (
                    <div className="rounded-lg border border-slate-200 bg-slate-50 min-h-[120px] flex items-center justify-center">
                      <p className="text-slate-500 p-6">{artifactsError}</p>
                    </div>
                  ) : (
                    <div className="space-y-4">
                      {artifacts.some((item) => item.mimeType.startsWith('video/')) && (
                        <div className="space-y-4">
                          {artifacts
                            .filter((item) => item.mimeType.startsWith('video/'))
                            .map((item) => (
                              <div key={item.name} className="rounded-lg border border-slate-200 bg-black overflow-hidden">
                                <video
                                  controls
                                  preload="metadata"
                                  src={item.url}
                                  className="w-full max-h-[60vh]"
                                  onLoadedMetadata={(event) => {
                                    const video = event.currentTarget;
                                    const startMs = detailCapture?.videoMarkers?.startMs ?? 0;
                                    const startSec = startMs / 1000;
                                    if (
                                      startSec > 0 &&
                                      Number.isFinite(video.duration) &&
                                      startSec < video.duration
                                    ) {
                                      video.currentTime = startSec;
                                    }
                                  }}
                                >
                                  Seu navegador não suporta a reprodução do vídeo.
                                </video>
                              </div>
                            ))}
                        </div>
                      )}

                      {artifacts.some((item) => item.mimeType.startsWith('image/')) && (
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                          {artifacts
                            .filter((item) => item.mimeType.startsWith('image/'))
                            .map((item) => (
                              <div
                                key={item.name}
                                className="rounded-lg border border-slate-200 bg-slate-50 overflow-hidden"
                              >
                                {/* eslint-disable-next-line @next/next/no-img-element */}
                                <img
                                  src={item.url}
                                  alt={`${item.name} — ${selectedRecord.title}`}
                                  className="w-full h-auto"
                                />
                              </div>
                            ))}
                        </div>
                      )}
                    </div>
                  )}
                </>
              )}
            </div>
          </div>
        </div>
      )}

      {/* TOAST */}
      {toastMessage && (
        <div className="fixed bottom-8 right-8 bg-slate-800 text-white px-6 py-3 rounded-lg shadow-lg z-50 animate-in slide-in-from-bottom-5">
          {toastMessage}
        </div>
      )}
    </div>
  );
}
