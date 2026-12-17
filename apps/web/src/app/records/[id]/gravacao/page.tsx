// apps/web/src/app/records/[id]/gravacao/page.tsx
'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { Header } from '@/components/Header';
import { useAuth } from '@/contexts/AuthContext';
import {
  captureErrorMessage,
  captureService,
  captureStreamUrl,
  type CaptureResponse,
  type VideoMarkers,
} from '@/services/capture';

type Viewport = { width: number; height: number };

type SessionInfo = {
  viewport: Viewport;
  sessionStartedAt: string;
  elapsedBaseMs: number;
  syncedAt: number;
  maxDurationMs: number;
};

type SessionMessage = {
  type: 'session';
  captureId: string;
  viewport: Viewport;
  sessionStartedAt: string;
  elapsedMs: number;
  maxDurationMs: number;
  videoMarkers: VideoMarkers | null;
};

type ConnectionStatus =
  | 'connecting'
  | 'connected'
  | 'reconnecting'
  | 'unauthorized'
  | 'error';

const MOUSE_BUTTONS: Record<number, 'left' | 'middle' | 'right'> = {
  0: 'left',
  1: 'middle',
  2: 'right',
};

const MODIFIER_KEYS = new Set(['Shift', 'Control', 'Alt', 'Meta']);

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

function formatClock(ms: number): string {
  const totalSeconds = Math.max(0, Math.floor(ms / 1000));
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
}

export default function RecordingPage() {
  const params = useParams<{ id: string }>();
  const captureId = decodeURIComponent(String(params.id ?? ''));
  const router = useRouter();
  const { user, loading: authLoading, refreshBalance } = useAuth();

  const [capture, setCapture] = useState<CaptureResponse | null>(null);
  const [markers, setMarkers] = useState<VideoMarkers | null>(null);
  const [session, setSession] = useState<SessionInfo | null>(null);
  const [connection, setConnection] = useState<ConnectionStatus>('connecting');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [frameUrl, setFrameUrl] = useState('');
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [confirmCancel, setConfirmCancel] = useState(false);
  const [now, setNow] = useState(() => Date.now());

  const wsRef = useRef<WebSocket | null>(null);
  const frameUrlRef = useRef('');
  const lastMoveAtRef = useRef(0);
  const viewportRef = useRef<Viewport>({ width: 1280, height: 720 });

  const showNotice = useCallback((message: string) => {
    setNotice(message);
    window.setTimeout(() => {
      setNotice((current) => (current === message ? '' : current));
    }, 3500);
  }, []);

  // Carrega o estado atual (título, artefatos, marcadores)
  useEffect(() => {
    if (!captureId || !user) return;
    let cancelled = false;

    captureService
      .getCapture(captureId)
      .then((data) => {
        if (cancelled) return;
        setCapture(data);
        setMarkers(data.videoMarkers);
      })
      .catch((err) => {
        if (!cancelled) setError(captureErrorMessage(err));
      });

    return () => {
      cancelled = true;
    };
  }, [captureId, user]);

  // Relógio local para cronômetros
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, []);

  // Libera a URL do último quadro ao desmontar
  useEffect(() => {
    return () => {
      if (frameUrlRef.current) URL.revokeObjectURL(frameUrlRef.current);
    };
  }, []);

  // Conexão WebSocket com o gateway (autenticação na primeira mensagem)
  useEffect(() => {
    if (!captureId || !user) return;

    const token = localStorage.getItem('token');
    if (!token) {
      router.replace('/login');
      return;
    }

    let disposed = false;
    let reconnectTimer: number | null = null;
    let attempt = 0;

    const connect = () => {
      if (disposed) return;
      setConnection(attempt === 0 ? 'connecting' : 'reconnecting');

      const ws = new WebSocket(captureStreamUrl(captureId));
      ws.binaryType = 'arraybuffer';
      wsRef.current = ws;

      ws.onopen = () => {
        ws.send(JSON.stringify({ token }));
      };

      ws.onmessage = (event) => {
        if (typeof event.data === 'string') {
          try {
            const message = JSON.parse(event.data) as SessionMessage;
            if (message.type === 'session') {
              viewportRef.current = message.viewport;
              setSession({
                viewport: message.viewport,
                sessionStartedAt: message.sessionStartedAt,
                elapsedBaseMs: message.elapsedMs,
                syncedAt: Date.now(),
                maxDurationMs: message.maxDurationMs,
              });
              setMarkers(message.videoMarkers);
              setConnection('connected');
              setError('');
              attempt = 0;
            }
          } catch {
            // mensagem desconhecida; ignora
          }
          return;
        }

        if (event.data instanceof ArrayBuffer) {
          const previous = frameUrlRef.current;
          const next = URL.createObjectURL(new Blob([event.data], { type: 'image/jpeg' }));
          frameUrlRef.current = next;
          setFrameUrl(next);
          if (previous) {
            window.setTimeout(() => URL.revokeObjectURL(previous), 1000);
          }
        }
      };

      ws.onclose = (event) => {
        if (wsRef.current === ws) wsRef.current = null;
        if (disposed) return;

        if (event.code === 4401) {
          setConnection('unauthorized');
          setError('Sua sessão expirou. Faça login novamente.');
          return;
        }
        if (event.code === 4404) {
          setConnection('error');
          setError('Registro não encontrado.');
          return;
        }
        if (event.code === 4409) {
          setConnection('error');
          setError(
            'Não foi possível abrir a sessão de gravação. O registro pode ter sido encerrado ou o navegador remoto falhou.',
          );
          return;
        }
        if (event.code === 1008) {
          setConnection('error');
          setError('Muitos eventos enviados em sequência. Recarregue a página para continuar.');
          return;
        }

        setConnection('reconnecting');
        const delay = Math.min(5000, 1000 * 2 ** Math.min(attempt, 2));
        attempt += 1;
        reconnectTimer = window.setTimeout(connect, delay);
      };

      ws.onerror = () => {
        // onclose decide a reconexão
      };
    };

    connect();

    return () => {
      disposed = true;
      if (reconnectTimer !== null) window.clearTimeout(reconnectTimer);
      const ws = wsRef.current;
      wsRef.current = null;
      ws?.close();
    };
  }, [captureId, router, user]);

  const sendInput = useCallback((input: Record<string, unknown>) => {
    const ws = wsRef.current;
    if (ws?.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify(input));
    }
  }, []);

  const toRemotePoint = useCallback((event: React.MouseEvent<HTMLElement>) => {
    const rect = event.currentTarget.getBoundingClientRect();
    const viewport = viewportRef.current;
    const x = clamp(
      Math.round(((event.clientX - rect.left) / rect.width) * viewport.width),
      0,
      viewport.width,
    );
    const y = clamp(
      Math.round(((event.clientY - rect.top) / rect.height) * viewport.height),
      0,
      viewport.height,
    );
    return { x, y };
  }, []);

  // Eventos de mouse (cliques, movimento e soltar fora do quadro)
  const pressedButtonRef = useRef<'left' | 'middle' | 'right' | null>(null);
  const lastPointRef = useRef({ x: 0, y: 0 });

  useEffect(() => {
    const onWindowMouseUp = () => {
      const button = pressedButtonRef.current;
      if (!button) return;
      pressedButtonRef.current = null;
      const { x, y } = lastPointRef.current;
      sendInput({ type: 'mouse', action: 'up', x, y, button });
    };

    window.addEventListener('mouseup', onWindowMouseUp);
    return () => window.removeEventListener('mouseup', onWindowMouseUp);
  }, [sendInput]);

  function handleMouseMove(event: React.MouseEvent<HTMLElement>) {
    const timestamp = Date.now();
    if (timestamp - lastMoveAtRef.current < 33) return;
    lastMoveAtRef.current = timestamp;
    const { x, y } = toRemotePoint(event);
    lastPointRef.current = { x, y };
    sendInput({ type: 'mouse', action: 'move', x, y });
  }

  function handleMouseDown(event: React.MouseEvent<HTMLElement>) {
    if (event.button > 2) return;
    event.preventDefault();
    event.currentTarget.focus();
    const button = MOUSE_BUTTONS[event.button];
    pressedButtonRef.current = button;
    const { x, y } = toRemotePoint(event);
    lastPointRef.current = { x, y };
    sendInput({ type: 'mouse', action: 'down', x, y, button });
  }

  function handleMouseUp(event: React.MouseEvent<HTMLElement>) {
    if (event.button > 2) return;
    const button = MOUSE_BUTTONS[event.button];
    pressedButtonRef.current = null;
    const { x, y } = toRemotePoint(event);
    lastPointRef.current = { x, y };
    sendInput({ type: 'mouse', action: 'up', x, y, button });
  }

  // Rolagem: listener nativo para poder impedir a rolagem da página
  const frameHostRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const host = frameHostRef.current;
    if (!host || !session) return;

    const onWheel = (event: WheelEvent) => {
      event.preventDefault();
      const rect = host.getBoundingClientRect();
      const viewport = viewportRef.current;
      const x = clamp(
        Math.round(((event.clientX - rect.left) / rect.width) * viewport.width),
        0,
        viewport.width,
      );
      const y = clamp(
        Math.round(((event.clientY - rect.top) / rect.height) * viewport.height),
        0,
        viewport.height,
      );
      sendInput({
        type: 'mouse',
        action: 'wheel',
        x,
        y,
        deltaX: clamp(Math.round(event.deltaX), -10000, 10000),
        deltaY: clamp(Math.round(event.deltaY), -10000, 10000),
      });
    };

    host.addEventListener('wheel', onWheel, { passive: false });
    return () => host.removeEventListener('wheel', onWheel);
  }, [sendInput, session]);

  function handleKeyDown(event: React.KeyboardEvent<HTMLElement>) {
    if (event.ctrlKey && ['c', 'v', 'x', 'a'].includes(event.key.toLowerCase())) {
      return;
    }

    if (event.ctrlKey || event.metaKey || event.altKey) {
      if (event.key.length === 1) return;
    }

    if (event.key.length === 1 && !event.ctrlKey && !event.metaKey && !event.altKey) {
      event.preventDefault();
      sendInput({ type: 'text', text: event.key });
      return;
    }

    if (MODIFIER_KEYS.has(event.key)) {
      event.preventDefault();
      sendInput({ type: 'key', action: 'down', key: event.key });
      return;
    }

    event.preventDefault();
    sendInput({ type: 'key', action: 'press', key: event.key });
  }

  function handleKeyUp(event: React.KeyboardEvent<HTMLElement>) {
    if (MODIFIER_KEYS.has(event.key)) {
      event.preventDefault();
      sendInput({ type: 'key', action: 'up', key: event.key });
    }
  }

  // Ações de controle
  async function runAction(name: string, action: () => Promise<void>) {
    if (busyAction) return;
    setBusyAction(name);
    setError('');
    try {
      await action();
    } catch (err) {
      setError(captureErrorMessage(err));
    } finally {
      setBusyAction(null);
    }
  }

  async function handleStartRecording() {
    await runAction('start', async () => {
      const updated = await captureService.startRecording(captureId);
      setCapture(updated);
      setMarkers(updated.videoMarkers);
      showNotice('Gravação iniciada.');
    });
  }

  async function handleStopRecording() {
    await runAction('stop', async () => {
      const updated = await captureService.stopRecording(captureId);
      setCapture(updated);
      setMarkers(updated.videoMarkers);
      showNotice('Gravação encerrada.');
    });
  }

  async function handleScreenshot() {
    await runAction('screenshot', async () => {
      await captureService.takeScreenshot(captureId);
      const updated = await captureService.getCapture(captureId);
      setCapture(updated);
      showNotice('Captura de tela salva.');
    });
  }

  async function handleComplete() {
    await runAction('complete', async () => {
      await captureService.completeCapture(captureId);
      await refreshBalance();
      router.push('/records');
    });
  }

  async function handleInterrupt() {
    await runAction('interrupt', async () => {
      setConfirmCancel(false);
      await captureService.interruptCapture(captureId);
      await refreshBalance();
      router.push('/records');
    });
  }

  if (authLoading) return <p className="text-center mt-10">Carregando...</p>;
  if (!user) return null;

  const elapsedMs = session
    ? session.elapsedBaseMs + (now - session.syncedAt)
    : 0;
  const remainingMs = session ? Math.max(0, session.maxDurationMs - elapsedMs) : 0;
  const recordingActive = Boolean(markers && markers.endMs === undefined);
  const recordingEnded = Boolean(markers && markers.endMs !== undefined);
  const recordingElapsedMs =
    markers && markers.endMs !== undefined
      ? markers.endMs - markers.startMs
      : markers
        ? Math.max(0, elapsedMs - markers.startMs)
        : 0;
  const nearLimit = Boolean(session) && remainingMs > 0 && remainingMs <= 60_000;
  const timeUp = Boolean(session) && remainingMs === 0;
  const terminal = capture?.status === 'COMPLETED' || capture?.status === 'INTERRUPTED';
  const connected = connection === 'connected';

  return (
    <div className="min-h-screen bg-slate-50">
      <Header />
      <main className="max-w-6xl mx-auto p-6 space-y-4">
        <div className="flex flex-wrap justify-between items-start gap-4">
          <div>
            <h1 className="text-2xl font-bold text-slate-800">
              {capture?.title ?? 'Sessão de gravação'}
            </h1>
            <p className="text-sm text-slate-500 break-all">{capture?.url}</p>
          </div>
          <div className="flex items-center gap-3 text-sm">
            <span
              className={`px-3 py-1 rounded-full font-medium ${
                connected
                  ? 'bg-emerald-100 text-emerald-700'
                  : connection === 'reconnecting' || connection === 'connecting'
                    ? 'bg-yellow-100 text-yellow-700'
                    : 'bg-red-100 text-red-700'
              }`}
            >
              {connection === 'connected'
                ? 'Conectado'
                : connection === 'connecting'
                  ? 'Conectando...'
                  : connection === 'reconnecting'
                    ? 'Reconectando...'
                    : 'Desconectado'}
            </span>
            <span className="text-slate-600">
              Tempo restante: <strong>{formatClock(remainingMs)}</strong>
            </span>
          </div>
        </div>

        {error && (
          <div className="p-4 bg-red-50 border border-red-200 rounded-lg text-red-700 text-sm">
            {error}
          </div>
        )}

        {nearLimit && !timeUp && (
          <div className="p-4 bg-amber-50 border border-amber-200 rounded-lg text-amber-800 text-sm">
            Falta menos de 1 minuto para o limite de 10 minutos. O registro será concluído
            automaticamente ao final.
          </div>
        )}

        {timeUp && !terminal && (
          <div className="p-4 bg-amber-50 border border-amber-200 rounded-lg text-amber-800 text-sm">
            Tempo esgotado. O registro está sendo concluído automaticamente.
          </div>
        )}

        {terminal ? (
          <div className="bg-white border border-slate-200 rounded-xl p-8 text-center space-y-4">
            <p className="text-lg font-medium text-slate-700">
              {capture?.status === 'COMPLETED'
                ? 'Este registro já foi concluído.'
                : 'Este registro foi interrompido.'}
            </p>
            <button
              onClick={() => router.push('/records')}
              className="bg-slate-800 text-white px-5 py-2 rounded-md hover:bg-slate-700"
            >
              Voltar para registros
            </button>
          </div>
        ) : (
          <>
            <div
              ref={frameHostRef}
              tabIndex={0}
              onKeyDown={handleKeyDown}
              onKeyUp={handleKeyUp}
              onMouseMove={handleMouseMove}
              onMouseDown={handleMouseDown}
              onMouseUp={handleMouseUp}
              onContextMenu={(event) => event.preventDefault()}
              className="relative w-full aspect-video bg-slate-900 rounded-xl overflow-hidden border border-slate-300 focus:outline-none focus:ring-2 focus:ring-emerald-500 cursor-crosshair select-none"
            >
              {frameUrl ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={frameUrl}
                  alt="Tela do navegador remoto"
                  draggable={false}
                  className="w-full h-full object-contain pointer-events-none"
                />
              ) : (
                <div className="absolute inset-0 flex items-center justify-center text-slate-300 text-sm">
                  {connection === 'connected'
                    ? 'Aguardando a primeira imagem do navegador remoto...'
                    : 'Abrindo o navegador remoto...'}
                </div>
              )}
            </div>

            <p className="text-xs text-slate-500">
              Clique na tela acima para interagir com o navegador remoto. Você pode fechar esta aba:
              a sessão continua ativa e pode ser retomada até o limite de 10 minutos.
            </p>

            <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-wrap items-center gap-3">
              {recordingActive ? (
                <button
                  onClick={handleStopRecording}
                  disabled={Boolean(busyAction) || !connected}
                  className="bg-red-600 text-white px-4 py-2 rounded-md font-medium hover:bg-red-700 disabled:opacity-50"
                >
                  ⏹ Parar gravação
                </button>
              ) : (
                <button
                  onClick={handleStartRecording}
                  disabled={Boolean(busyAction) || !connected || recordingEnded}
                  className="bg-emerald-600 text-white px-4 py-2 rounded-md font-medium hover:bg-emerald-700 disabled:opacity-50"
                >
                  ⏺ Iniciar gravação
                </button>
              )}

              <button
                onClick={handleScreenshot}
                disabled={Boolean(busyAction) || !connected}
                className="bg-slate-700 text-white px-4 py-2 rounded-md font-medium hover:bg-slate-600 disabled:opacity-50"
              >
                📷 Captura de tela
              </button>

              <div className="ml-auto flex items-center gap-3">
                <button
                  onClick={() => setConfirmCancel(true)}
                  disabled={Boolean(busyAction)}
                  className="text-red-600 px-4 py-2 rounded-md font-medium hover:bg-red-50 disabled:opacity-50"
                >
                  Cancelar
                </button>
                <button
                  onClick={handleComplete}
                  disabled={Boolean(busyAction)}
                  className="bg-blue-600 text-white px-4 py-2 rounded-md font-medium hover:bg-blue-700 disabled:opacity-50"
                >
                  Concluir registro
                </button>
              </div>
            </div>

            <div className="flex flex-wrap gap-6 text-sm text-slate-600">
              <span>
                {recordingActive
                  ? `Gravando trecho: ${formatClock(recordingElapsedMs)}`
                  : recordingEnded
                    ? `Trecho gravado: ${formatClock(recordingElapsedMs)}`
                    : 'Gravação não iniciada'}
              </span>
              <span>Capturas de tela: {capture?.artifacts.filter((a) => a.mimeType.startsWith('image/')).length ?? 0}</span>
            </div>
          </>
        )}
      </main>

      {confirmCancel && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50">
          <div className="bg-white rounded-xl shadow-xl w-full max-w-sm p-6 space-y-4">
            <h2 className="text-lg font-bold text-slate-800">Cancelar registro?</h2>
            <p className="text-sm text-slate-600">
              A sessão será encerrada, nenhum artefato será salvo e o crédito reservado será
              liberado.
            </p>
            <div className="flex justify-end gap-3">
              <button
                onClick={() => setConfirmCancel(false)}
                disabled={busyAction === 'interrupt'}
                className="px-4 py-2 rounded-md border border-slate-300 text-slate-700 hover:bg-slate-50"
              >
                Voltar
              </button>
              <button
                onClick={handleInterrupt}
                disabled={busyAction === 'interrupt'}
                className="px-4 py-2 rounded-md bg-red-600 text-white font-medium hover:bg-red-700 disabled:opacity-50"
              >
                Cancelar registro
              </button>
            </div>
          </div>
        </div>
      )}

      {notice && (
        <div className="fixed bottom-8 right-8 bg-slate-800 text-white px-6 py-3 rounded-lg shadow-lg z-50">
          {notice}
        </div>
      )}
    </div>
  );
}
