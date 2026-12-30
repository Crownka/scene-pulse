'use client';

import { ArrowRight, KeyRound, Radio, Users } from 'lucide-react';
import Link from 'next/link';
import { type FormEvent, useState } from 'react';
import { ApiClientError, joinSession } from '@/lib/api';
import {
  normalizeInviteCode,
  saveStoredSessionAuth,
} from '@/lib/sessionStorage';
import type { SessionSnapshot, StoredSessionAuth } from '@/lib/types';

interface InlineJoinCardProps {
  inviteCode: string;
  onJoined: (auth: StoredSessionAuth, initialState: SessionSnapshot) => void;
}

export function InlineJoinCard({ inviteCode, onJoined }: InlineJoinCardProps) {
  const normalizedCode = normalizeInviteCode(inviteCode);
  const [nickname, setNickname] = useState('');
  const [joinAsGm, setJoinAsGm] = useState(false);
  const [gmSecret, setGmSecret] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);

    if (!nickname.trim()) {
      setError('Introduza o seu apelido para entrar na mesa.');
      return;
    }
    if (joinAsGm && !gmSecret.trim()) {
      setError('Introduza a chave secreta do Mestre (gmSecret).');
      return;
    }

    setLoading(true);
    try {
      const res = await joinSession(normalizedCode, {
        nickname: nickname.trim(),
        role: joinAsGm ? 'gm' : 'player',
        ...(joinAsGm ? { gmSecret: gmSecret.trim() } : {}),
      });

      const auth: StoredSessionAuth = {
        token: res.token,
        role: res.participant.role,
        nickname: res.participant.nickname,
        inviteCode: normalizedCode,
        ...(joinAsGm ? { gmSecret: gmSecret.trim() } : {}),
      };

      saveStoredSessionAuth(auth);
      onJoined(auth, res.state);
    } catch (err) {
      setError(
        err instanceof ApiClientError
          ? err.message
          : 'Não foi possível entrar na sala.',
      );
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-obsidian px-4 py-10 tactical-grid">
      <div className="w-full max-w-md rounded-2xl border border-white/15 bg-graphite/95 p-6 shadow-2xl">
        <div className="mb-5 flex items-center justify-between">
          <Link
            href="/"
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-300 hover:text-white"
          >
            <Radio className="h-3.5 w-3.5 text-cyan-400" />
            Scene <span className="text-cyan-400">Pulse</span>
          </Link>
          <span className="rounded-md border border-cyan-400/35 bg-cyan-500/10 px-2.5 py-0.5 font-mono text-xs font-semibold tracking-widest text-cyan-200">
            {normalizedCode}
          </span>
        </div>

        <div className="mb-5 flex items-center gap-2.5">
          <div className="flex h-9 w-9 items-center justify-center rounded-lg border border-emerald-400/30 bg-emerald-500/10 text-emerald-300">
            <Users className="h-4 w-4" />
          </div>
          <div>
            <h1 className="text-lg font-semibold text-white">
              Entrar na Sala {normalizedCode}
            </h1>
            <p className="text-xs text-slate-400">
              A sua sessão fica isolada neste separador do navegador.
            </p>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label
              htmlFor="inline-nickname"
              className="mb-1.5 block text-xs font-medium tracking-wide text-slate-300 uppercase"
            >
              Apelido na Mesa
            </label>
            <input
              id="inline-nickname"
              type="text"
              maxLength={64}
              value={nickname}
              onChange={(e) => setNickname(e.target.value)}
              placeholder="Ex: Nadia, Vex..."
              className="w-full rounded-xl border border-white/10 bg-obsidian px-3.5 py-2.5 text-sm text-white placeholder:text-slate-600 focus:border-emerald-400/60 focus:outline-none"
              autoFocus
              required
            />
          </div>

          <div className="rounded-xl border border-white/10 bg-surface/70 p-3">
            <label className="flex cursor-pointer items-center gap-2 text-xs text-slate-200">
              <input
                type="checkbox"
                checked={joinAsGm}
                onChange={(e) => setJoinAsGm(e.target.checked)}
                className="h-3.5 w-3.5 rounded border-white/20 bg-obsidian text-amber-400"
              />
              <KeyRound className="h-3.5 w-3.5 text-amber-400" />
              Entrar como Mestre (com chave secreta)
            </label>

            {joinAsGm && (
              <input
                type="password"
                value={gmSecret}
                onChange={(e) => setGmSecret(e.target.value)}
                placeholder="Cole a chave secreta (gmSecret)"
                className="mt-2.5 w-full rounded-lg border border-amber-400/35 bg-obsidian px-3 py-2 font-mono text-xs text-white placeholder:text-slate-600 focus:border-amber-400/70 focus:outline-none"
                required={joinAsGm}
              />
            )}
          </div>

          {error && (
            <div className="rounded-xl border border-rose-500/40 bg-rose-500/10 px-3 py-2 text-xs text-rose-200">
              {error}
            </div>
          )}

          <button
            type="submit"
            disabled={loading}
            className="inline-flex w-full items-center justify-center gap-2 rounded-xl border border-emerald-400/45 bg-emerald-500/20 py-2.5 text-sm font-semibold text-emerald-100 transition hover:bg-emerald-500/30 disabled:opacity-50"
          >
            {loading
              ? 'A entrar...'
              : joinAsGm
                ? 'Entrar como Mestre'
                : 'Entrar na Mesa'}
            <ArrowRight className="h-4 w-4" />
          </button>
        </form>
      </div>
    </div>
  );
}
