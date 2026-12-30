'use client';

import {
  Check,
  ChevronDown,
  Copy,
  Crown,
  Download,
  KeyRound,
  Link2,
  LogOut,
  User,
  Wifi,
  WifiOff,
} from 'lucide-react';
import Link from 'next/link';
import { useState } from 'react';
import { getMoodTheme } from '@/lib/mood';
import { formatRoleBadgeLabel } from '@/lib/sessionState';
import type {
  Participant,
  ParticipantRole,
  SessionInfo,
} from '@/lib/types';

interface SessionTopBarProps {
  session: SessionInfo;
  participants: Participant[];
  role: ParticipantRole;
  nickname: string;
  gmSecret?: string;
  connected: boolean;
  onExportMarkdown: (includePrivate: boolean) => Promise<void>;
  onLeaveSession: () => void;
}

export function SessionTopBar({
  session,
  participants,
  role,
  nickname,
  gmSecret,
  connected,
  onExportMarkdown,
  onLeaveSession,
}: SessionTopBarProps) {
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [showSecretPopover, setShowSecretPopover] = useState(false);
  const [showExportMenu, setShowExportMenu] = useState(false);
  const [exporting, setExporting] = useState(false);

  const isGm = role === 'gm';
  const moodTheme = getMoodTheme(session.currentMood);
  const roleBadgeLabel = formatRoleBadgeLabel(role, nickname);

  async function copyText(key: string, value: string) {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedKey(key);
      setTimeout(() => {
        setCopiedKey((current) => (current === key ? null : current));
      }, 1800);
    } catch {
      // Clipboard fallback ignored gracefully
    }
  }

  function handleCopyPlayerLink() {
    if (typeof window === 'undefined') {
      return;
    }
    const url = `${window.location.origin}/?join=${encodeURIComponent(session.inviteCode)}`;
    void copyText('playerLink', url);
  }

  async function handleExport(includePrivate: boolean) {
    setExporting(true);
    setShowExportMenu(false);
    try {
      await onExportMarkdown(includePrivate);
    } finally {
      setExporting(false);
    }
  }

  return (
    <header className="sticky top-0 z-30 border-b border-white/10 bg-obsidian/90 backdrop-blur-md">
      {/* Reactive top mood pulse bar */}
      <div
        className={`h-1 w-full bg-gradient-to-r transition-all duration-500 ${moodTheme.topBarClass}`}
      />

      <div className="mx-auto max-w-[1440px] px-4 py-3 sm:px-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          {/* Left: Brand, Title, System, Mood, Role */}
          <div className="flex min-w-0 flex-wrap items-center gap-2.5">
            <Link
              href="/"
              className="rounded-lg border border-white/10 bg-graphite px-2.5 py-1 text-xs font-semibold tracking-tight text-slate-200 hover:border-white/25 hover:text-white"
            >
              Scene <span className="text-cyan-400">Pulse</span>
            </Link>

            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="truncate text-base font-semibold text-white sm:text-lg">
                  {session.title}
                </h1>
                <span className="rounded-md border border-white/10 bg-surface px-2 py-0.5 text-[11px] text-slate-300">
                  {session.systemName}
                </span>
              </div>
            </div>

            {/* Mood badge */}
            <span
              className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-semibold transition-all duration-500 ${moodTheme.badgeClass}`}
            >
              <span
                className={`h-2 w-2 rounded-full ${moodTheme.dotClass} animate-pulse`}
              />
              {moodTheme.label}
            </span>

            {/* Role badge */}
            <span
              className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs font-semibold ${
                isGm
                  ? 'border-amber-400/45 bg-amber-500/15 text-amber-200'
                  : 'border-slate-500/40 bg-slate-500/15 text-slate-200'
              }`}
            >
              {isGm ? (
                <Crown className="h-3 w-3 text-amber-300" />
              ) : (
                <User className="h-3 w-3 text-slate-300" />
              )}
              {roleBadgeLabel}
            </span>
          </div>

          {/* Right: Connection, Invite, Secret, Export, Leave */}
          <div className="flex flex-wrap items-center gap-2">
            {/* Connection status */}
            <span
              className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-medium ${
                connected
                  ? 'border-emerald-400/35 bg-emerald-500/10 text-emerald-200'
                  : 'border-amber-400/40 bg-amber-500/15 text-amber-200'
              }`}
            >
              {connected ? (
                <Wifi className="h-3 w-3 text-emerald-400" />
              ) : (
                <WifiOff className="h-3 w-3 animate-pulse text-amber-400" />
              )}
              {connected ? 'Conectado' : 'Reconectando...'}
            </span>

            {/* Invite code copy */}
            <button
              type="button"
              onClick={() => void copyText('inviteCode', session.inviteCode)}
              title="Copiar código da sala"
              className="inline-flex items-center gap-1.5 rounded-lg border border-white/15 bg-graphite px-2.5 py-1 font-mono text-xs font-semibold tracking-wider text-slate-100 transition hover:border-white/30"
            >
              {session.inviteCode}
              {copiedKey === 'inviteCode' ? (
                <Check className="h-3.5 w-3.5 text-emerald-400" />
              ) : (
                <Copy className="h-3.5 w-3.5 text-slate-400" />
              )}
            </button>

            {/* Copy Player Link */}
            <button
              type="button"
              onClick={handleCopyPlayerLink}
              className="inline-flex items-center gap-1.5 rounded-lg border border-white/15 bg-surface px-2.5 py-1 text-xs font-medium text-slate-200 transition hover:border-cyan-400/50 hover:text-white"
            >
              {copiedKey === 'playerLink' ? (
                <>
                  <Check className="h-3.5 w-3.5 text-emerald-400" />
                  Link copiado
                </>
              ) : (
                <>
                  <Link2 className="h-3.5 w-3.5 text-cyan-300" />
                  Copiar Link de Jogador
                </>
              )}
            </button>

            {/* GM Secret button */}
            {isGm && gmSecret && (
              <div className="relative">
                <button
                  type="button"
                  onClick={() => setShowSecretPopover((prev) => !prev)}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-amber-400/35 bg-amber-500/10 px-2.5 py-1 text-xs font-medium text-amber-200 transition hover:bg-amber-500/20"
                >
                  <KeyRound className="h-3.5 w-3.5" />
                  Chave Mestre
                </button>

                {showSecretPopover && (
                  <div className="absolute right-0 mt-2 w-72 rounded-xl border border-amber-400/40 bg-graphite p-3 shadow-2xl">
                    <p className="mb-1.5 text-[11px] font-semibold text-amber-200">
                      Chave Secreta do Mestre (gmSecret)
                    </p>
                    <p className="mb-2 text-[11px] text-slate-400">
                      Use esta chave apenas para autenticar o Mestre em outro dispositivo ou aba.
                    </p>
                    <div className="flex items-center gap-1.5 rounded-lg border border-white/10 bg-obsidian px-2.5 py-1.5">
                      <code className="min-w-0 flex-1 truncate font-mono text-[11px] text-amber-100">
                        {gmSecret}
                      </code>
                      <button
                        type="button"
                        onClick={() => void copyText('gmSecret', gmSecret)}
                        className="rounded p-1 text-slate-300 hover:bg-white/10 hover:text-white"
                        aria-label="Copiar chave secreta"
                      >
                        {copiedKey === 'gmSecret' ? (
                          <Check className="h-3.5 w-3.5 text-emerald-400" />
                        ) : (
                          <Copy className="h-3.5 w-3.5" />
                        )}
                      </button>
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* Export .md */}
            {isGm ? (
              <div className="relative">
                <button
                  type="button"
                  disabled={exporting}
                  onClick={() => setShowExportMenu((prev) => !prev)}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-white/15 bg-surface px-2.5 py-1 text-xs font-medium text-slate-200 transition hover:border-white/30 hover:text-white disabled:opacity-50"
                >
                  <Download className="h-3.5 w-3.5 text-cyan-300" />
                  Exportar .md
                  <ChevronDown className="h-3 w-3 text-slate-400" />
                </button>

                {showExportMenu && (
                  <div className="absolute right-0 mt-2 w-60 rounded-xl border border-white/15 bg-graphite p-1.5 shadow-2xl">
                    <button
                      type="button"
                      onClick={() => void handleExport(true)}
                      className="flex w-full flex-col rounded-lg px-3 py-2 text-left hover:bg-white/10"
                    >
                      <span className="text-xs font-semibold text-white">
                        Exportar Completo (Mestre)
                      </span>
                      <span className="text-[11px] text-slate-400">
                        Inclui notas privadas, relógios ocultos e eventos gm_only
                      </span>
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleExport(false)}
                      className="flex w-full flex-col rounded-lg px-3 py-2 text-left hover:bg-white/10"
                    >
                      <span className="text-xs font-semibold text-slate-100">
                        Exportar Público (Jogadores)
                      </span>
                      <span className="text-[11px] text-slate-400">
                        Versão segura sem segredos do Mestre
                      </span>
                    </button>
                  </div>
                )}
              </div>
            ) : (
              <button
                type="button"
                disabled={exporting}
                onClick={() => void handleExport(false)}
                className="inline-flex items-center gap-1.5 rounded-lg border border-white/15 bg-surface px-2.5 py-1 text-xs font-medium text-slate-200 transition hover:border-white/30 hover:text-white disabled:opacity-50"
              >
                <Download className="h-3.5 w-3.5 text-cyan-300" />
                {exporting ? 'Exportando...' : 'Exportar .md'}
              </button>
            )}

            <button
              type="button"
              onClick={onLeaveSession}
              title="Sair desta aba"
              className="inline-flex items-center justify-center rounded-lg border border-white/10 bg-graphite p-1.5 text-slate-400 transition hover:border-rose-400/40 hover:text-rose-200"
            >
              <LogOut className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>

        {/* Compact Participants Presence Strip */}
        <div className="mt-2.5 flex flex-wrap items-center gap-1.5 border-t border-white/5 pt-2">
          <span className="mr-1 text-[10px] font-semibold tracking-wider text-slate-500 uppercase">
            Mesa ({participants.filter((p) => p.isOnline).length}/{participants.length} online):
          </span>
          {participants.map((participant) => (
            <span
              key={participant.id}
              className="inline-flex items-center gap-1.5 rounded-full border border-white/10 bg-surface/80 px-2 py-0.5 text-[11px] text-slate-200"
            >
              <span
                className={`h-1.5 w-1.5 rounded-full ${
                  participant.isOnline ? 'bg-emerald-400' : 'bg-slate-600'
                }`}
                title={participant.isOnline ? 'Online' : 'Offline'}
              />
              <span>{participant.nickname}</span>
              {participant.role === 'gm' && (
                <span className="font-mono text-[9px] font-semibold text-amber-300 uppercase">
                  GM
                </span>
              )}
            </span>
          ))}
        </div>
      </div>
    </header>
  );
}
