'use client';

import { AlertTriangle, RefreshCw } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { io, type Socket } from 'socket.io-client';
import {
  ApiClientError,
  downloadSessionMarkdown,
  fetchSessionSnapshot,
  getApiBaseUrl,
  importSessionMarkdown,
} from '@/lib/api';
import { getMoodTheme } from '@/lib/mood';
import {
  applyClockCreated,
  applyClockDeleted,
  applyClockUpdated,
  applyEventCreated,
  applyMoodUpdated,
  applyParticipantsUpdated,
  applySceneActivated,
} from '@/lib/sessionState';
import {
  clearStoredSessionAuth,
  loadStoredSessionAuth,
  normalizeInviteCode,
} from '@/lib/sessionStorage';
import type {
  Clock,
  ClockSegments,
  ClockVisibility,
  EventVisibility,
  MarkdownWarning,
  Participant,
  Scene,
  SceneMood,
  SessionEvent,
  SessionSnapshot,
  SocketAck,
  StoredSessionAuth,
} from '@/lib/types';
import { ActiveSceneCard } from './ActiveSceneCard';
import { ClocksPanel } from './ClocksPanel';
import { type DiceRollClientInput, DiceRoller } from './DiceRoller';
import { DirectorControls } from './DirectorControls';
import { EventFeed } from './EventFeed';
import { ImportMarkdownModal } from './ImportMarkdownModal';
import { InlineJoinCard } from './InlineJoinCard';
import { SessionTopBar } from './SessionTopBar';

interface SessionConsoleProps {
  inviteCode: string;
}

export function SessionConsole({ inviteCode }: SessionConsoleProps) {
  const router = useRouter();
  const normalizedCode = useMemo(
    () => normalizeInviteCode(inviteCode),
    [inviteCode],
  );

  const [auth, setAuth] = useState<StoredSessionAuth | null>(null);
  const [hydrated, setHydrated] = useState(false);
  const [snapshot, setSnapshot] = useState<SessionSnapshot | null>(null);
  const [loadingSnapshot, setLoadingSnapshot] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [connected, setConnected] = useState(false);
  const [bannerError, setBannerError] = useState<string | null>(null);
  const [importModalOpen, setImportModalOpen] = useState(false);

  const socketRef = useRef<Socket | null>(null);

  // Hydrate tab-isolated auth from sessionStorage
  useEffect(() => {
    const stored = loadStoredSessionAuth(normalizedCode);
    setAuth(stored);
    setHydrated(true);
  }, [normalizedCode]);

  const loadSnapshot = useCallback(
    async (activeAuth: StoredSessionAuth) => {
      setLoadingSnapshot(true);
      setLoadError(null);
      try {
        const fresh = await fetchSessionSnapshot(
          activeAuth.inviteCode,
          activeAuth.token,
        );
        setSnapshot(fresh);
      } catch (error) {
        if (
          error instanceof ApiClientError &&
          (error.status === 401 || error.status === 403)
        ) {
          clearStoredSessionAuth(normalizedCode);
          setAuth(null);
          setSnapshot(null);
          return;
        }
        setLoadError(
          error instanceof ApiClientError
            ? error.message
            : 'Não foi possível carregar o estado da sala.',
        );
      } finally {
        setLoadingSnapshot(false);
      }
    },
    [normalizedCode],
  );

  // Fetch initial REST snapshot whenever auth becomes available and snapshot is missing
  useEffect(() => {
    if (!auth) {
      return;
    }
    if (!snapshot) {
      void loadSnapshot(auth);
    }
  }, [auth, snapshot, loadSnapshot]);

  // Manage real-time Socket.IO connection
  useEffect(() => {
    if (!auth) {
      return;
    }

    const socket = io(getApiBaseUrl(), {
      auth: { token: auth.token },
      transports: ['websocket', 'polling'],
      reconnection: true,
      reconnectionAttempts: Infinity,
      reconnectionDelay: 1000,
    });

    socketRef.current = socket;

    socket.on('connect', () => {
      setConnected(true);
      setBannerError(null);
    });

    socket.on('disconnect', () => {
      setConnected(false);
    });

    socket.on('connect_error', (err) => {
      setConnected(false);
      if (err.message === 'UNAUTHORIZED') {
        clearStoredSessionAuth(normalizedCode);
        setAuth(null);
        setSnapshot(null);
      }
    });

    socket.on(
      'participants:updated',
      (payload: { participants: Participant[] }) => {
        setSnapshot((prev) =>
          prev ? applyParticipantsUpdated(prev, payload.participants) : prev,
        );
      },
    );

    socket.on('session:updated', (payload: { state: SessionSnapshot }) => {
      setSnapshot(payload.state);
    });

    socket.on(
      'scene:activated',
      (payload: {
        activeSceneId: string | null;
        currentMood: SceneMood;
        scene: Scene;
        event: SessionEvent;
      }) => {
        setSnapshot((prev) =>
          prev ? applySceneActivated(prev, payload) : prev,
        );
      },
    );

    socket.on('mood:updated', (payload: { currentMood: SceneMood }) => {
      setSnapshot((prev) =>
        prev ? applyMoodUpdated(prev, payload.currentMood) : prev,
      );
    });

    socket.on('clock:created', (payload: { clock: Clock }) => {
      setSnapshot((prev) =>
        prev ? applyClockCreated(prev, payload.clock) : prev,
      );
    });

    socket.on(
      'clock:updated',
      (payload: { clock: Clock; previousFilled: number; event: SessionEvent }) => {
        setSnapshot((prev) =>
          prev ? applyClockUpdated(prev, payload) : prev,
        );
      },
    );

    socket.on('clock:deleted', (payload: { clockId: string }) => {
      setSnapshot((prev) =>
        prev ? applyClockDeleted(prev, payload.clockId) : prev,
      );
    });

    socket.on('event:created', (payload: { event: SessionEvent }) => {
      setSnapshot((prev) =>
        prev ? applyEventCreated(prev, payload.event) : prev,
      );
    });

    socket.on('dice:rolled', (payload: { event: SessionEvent }) => {
      setSnapshot((prev) =>
        prev ? applyEventCreated(prev, payload.event) : prev,
      );
    });

    return () => {
      socket.disconnect();
      socketRef.current = null;
      setConnected(false);
    };
  }, [auth, normalizedCode]);

  const emitAction = useCallback(
    <T extends Record<string, unknown>>(
      eventName: string,
      payload: unknown,
    ): Promise<T> => {
      return new Promise((resolve, reject) => {
        const socket = socketRef.current;
        if (!socket || !socket.connected) {
          reject(new Error('Sem conexão em tempo real com o servidor.'));
          return;
        }
        socket.emit(eventName, payload, (ack: SocketAck<T>) => {
          if (!ack || !ack.ok) {
            const message =
              ack && !ack.ok
                ? ack.error.message
                : 'Ação rejeitada pelo servidor.';
            setBannerError(message);
            reject(new Error(message));
            return;
          }
          setBannerError(null);
          resolve(ack);
        });
      });
    },
    [],
  );

  async function handleSetMood(mood: SceneMood) {
    try {
      await emitAction('mood:set', { mood });
    } catch {
      // Banner already displays server error
    }
  }

  async function handleActivateScene(sceneId: string) {
    try {
      await emitAction('scene:activate', { sceneId });
    } catch {
      // Banner displays error
    }
  }

  async function handleCreateClock(input: {
    title: string;
    segments: ClockSegments;
    visibility: ClockVisibility;
  }) {
    await emitAction('clock:create', input);
  }

  function handleTickClock(clockId: string, delta: 1 | -1) {
    void emitAction('clock:tick', { clockId, delta }).catch(() => {
      // Handled via bannerError
    });
  }

  function handleToggleClockVisibility(clockId: string) {
    void emitAction('clock:toggleVisibility', { clockId }).catch(() => {
      // Handled via bannerError
    });
  }

  function handleDeleteClock(clockId: string) {
    void emitAction('clock:delete', { clockId }).catch(() => {
      // Handled via bannerError
    });
  }

  async function handleRollDice(input: DiceRollClientInput) {
    await emitAction('dice:roll', input);
  }

  async function handleAddNote(text: string, visibility: EventVisibility) {
    await emitAction('note:add', { text, visibility });
  }

  async function handleImportMarkdown(
    markdown: string,
  ): Promise<MarkdownWarning[]> {
    if (!auth) {
      return [];
    }
    const res = await importSessionMarkdown(
      auth.inviteCode,
      auth.token,
      markdown,
    );
    setSnapshot(res.state);
    return res.warnings;
  }

  async function handleExportMarkdown(includePrivate: boolean) {
    if (!auth) {
      return;
    }
    try {
      const { markdown, filename } = await downloadSessionMarkdown(
        auth.inviteCode,
        auth.token,
        includePrivate,
      );
      const blob = new Blob([markdown], {
        type: 'text/markdown;charset=utf-8',
      });
      const objectUrl = URL.createObjectURL(blob);
      const anchor = document.createElement('a');
      anchor.href = objectUrl;
      anchor.download = filename;
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      URL.revokeObjectURL(objectUrl);
    } catch (err) {
      setBannerError(
        err instanceof ApiClientError
          ? err.message
          : 'Erro ao exportar Markdown.',
      );
    }
  }

  function handleLeaveSession() {
    clearStoredSessionAuth(normalizedCode);
    socketRef.current?.disconnect();
    setAuth(null);
    setSnapshot(null);
    router.push('/');
  }

  if (!hydrated) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-obsidian text-sm text-slate-400">
        Inicializando console...
      </div>
    );
  }

  if (!auth) {
    return (
      <InlineJoinCard
        inviteCode={normalizedCode}
        onJoined={(joinedAuth, initialState) => {
          setAuth(joinedAuth);
          setSnapshot(initialState);
        }}
      />
    );
  }

  if (!snapshot) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center gap-4 bg-obsidian px-4 text-center">
        {loadError ? (
          <div className="max-w-md space-y-3 rounded-2xl border border-rose-500/40 bg-graphite p-6">
            <AlertTriangle className="mx-auto h-6 w-6 text-rose-400" />
            <p className="text-sm text-rose-200">{loadError}</p>
            <button
              type="button"
              onClick={() => void loadSnapshot(auth)}
              className="inline-flex items-center gap-2 rounded-lg border border-white/15 bg-surface px-4 py-2 text-xs font-semibold text-white hover:bg-panel"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              Tentar novamente
            </button>
          </div>
        ) : (
          <p className="text-sm text-slate-400">
            {loadingSnapshot
              ? `Sincronizando sala ${normalizedCode}...`
              : 'Preparando console em tempo real...'}
          </p>
        )}
      </div>
    );
  }

  const isGm = auth.role === 'gm';
  const moodTheme = getMoodTheme(snapshot.session.currentMood);
  const activeScene =
    snapshot.scenes.find((s) => s.id === snapshot.session.activeSceneId) ?? null;

  return (
    <div className="relative min-h-screen bg-obsidian tactical-grid">
      {/* Reactive atmospheric background glow */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-x-0 top-0 h-[440px] transition-all duration-700"
        style={{
          background: `radial-gradient(ellipse 75% 55% at 50% -15%, ${moodTheme.accentGlowRgba}, transparent 75%)`,
        }}
      />

      <SessionTopBar
        session={snapshot.session}
        participants={snapshot.participants}
        role={auth.role}
        nickname={auth.nickname}
        gmSecret={auth.gmSecret}
        connected={connected}
        onExportMarkdown={handleExportMarkdown}
        onLeaveSession={handleLeaveSession}
      />

      <main className="relative mx-auto max-w-[1440px] px-4 py-5 sm:px-6">
        {bannerError && (
          <div className="mb-4 flex items-center justify-between gap-3 rounded-xl border border-rose-500/40 bg-rose-500/10 px-4 py-2.5 text-xs text-rose-200">
            <span className="inline-flex items-center gap-2">
              <AlertTriangle className="h-4 w-4 shrink-0 text-rose-400" />
              {bannerError}
            </span>
            <button
              type="button"
              onClick={() => setBannerError(null)}
              className="text-rose-200/80 hover:text-white"
            >
              Fechar
            </button>
          </div>
        )}

        <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_390px] xl:grid-cols-[minmax(0,1fr)_420px]">
          {/* Primary Column — Pacing Board */}
          <div className="space-y-5">
            <ActiveSceneCard
              scene={activeScene}
              currentMood={snapshot.session.currentMood}
              isGm={isGm}
            />

            <ClocksPanel
              clocks={snapshot.clocks}
              mood={snapshot.session.currentMood}
              isGm={isGm}
              onCreateClock={handleCreateClock}
              onTickClock={handleTickClock}
              onToggleVisibility={handleToggleClockVisibility}
              onDeleteClock={handleDeleteClock}
            />

            {isGm && (
              <DirectorControls
                currentMood={snapshot.session.currentMood}
                activeSceneId={snapshot.session.activeSceneId}
                scenes={snapshot.scenes}
                onSetMood={handleSetMood}
                onActivateScene={handleActivateScene}
                onOpenImportModal={() => setImportModalOpen(true)}
              />
            )}
          </div>

          {/* Side Column — Authoritative Dice Roller & Live Feed */}
          <aside className="space-y-5 lg:sticky lg:top-28 lg:self-start">
            <DiceRoller
              isGm={isGm}
              connected={connected}
              currentMood={snapshot.session.currentMood}
              onRoll={handleRollDice}
            />

            <EventFeed
              events={snapshot.events}
              isGm={isGm}
              connected={connected}
              onAddNote={handleAddNote}
            />
          </aside>
        </div>
      </main>

      {isGm && (
        <ImportMarkdownModal
          open={importModalOpen}
          onClose={() => setImportModalOpen(false)}
          onImport={handleImportMarkdown}
        />
      )}
    </div>
  );
}
