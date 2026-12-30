'use client';

import {
  AlertTriangle,
  ArrowRight,
  ChevronDown,
  ChevronUp,
  FileText,
  KeyRound,
  Play,
  Plus,
  Radio,
  Shield,
  Sparkles,
  Upload,
  Users,
} from 'lucide-react';
import { useRouter, useSearchParams } from 'next/navigation';
import { type ChangeEvent, type FormEvent, useEffect, useState } from 'react';
import {
  ApiClientError,
  createDemoSession,
  createSession,
  joinSession,
} from '@/lib/api';
import {
  normalizeInviteCode,
  saveStoredSessionAuth,
} from '@/lib/sessionStorage';
import type { MarkdownWarning } from '@/lib/types';

export function LobbyClient() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const joinFromUrl = searchParams.get('join');

  // Demo state
  const [demoLoading, setDemoLoading] = useState(false);
  const [demoError, setDemoError] = useState<string | null>(null);

  // Create session state
  const [title, setTitle] = useState('');
  const [systemName, setSystemName] = useState('Forged in the Dark');
  const [gmNickname, setGmNickname] = useState('Mestre');
  const [markdownOpen, setMarkdownOpen] = useState(false);
  const [markdown, setMarkdown] = useState('');
  const [createLoading, setCreateLoading] = useState(false);
  const [createError, setCreateError] = useState<string | null>(null);
  const [createdWithWarnings, setCreatedWithWarnings] = useState<{
    inviteCode: string;
    warnings: MarkdownWarning[];
  } | null>(null);

  // Join session state
  const [inviteCode, setInviteCode] = useState('');
  const [nickname, setNickname] = useState('');
  const [joinAsGm, setJoinAsGm] = useState(false);
  const [gmSecret, setGmSecret] = useState('');
  const [joinLoading, setJoinLoading] = useState(false);
  const [joinError, setJoinError] = useState<string | null>(null);

  useEffect(() => {
    if (joinFromUrl && joinFromUrl.trim().length > 0) {
      setInviteCode(normalizeInviteCode(joinFromUrl));
      setJoinAsGm(false);
    }
  }, [joinFromUrl]);

  async function handleStartDemo() {
    setDemoError(null);
    setDemoLoading(true);
    try {
      const demo = await createDemoSession('Mestre');
      saveStoredSessionAuth({
        token: demo.gmToken,
        role: 'gm',
        nickname: 'Mestre',
        inviteCode: demo.playerInviteCode,
        gmSecret: demo.gmSecret,
      });
      router.push(`/session/${encodeURIComponent(demo.playerInviteCode)}`);
    } catch (error) {
      setDemoError(
        error instanceof ApiClientError
          ? error.message
          : 'Não foi possível contactar o servidor. Verifique se o backend está ativo.',
      );
    } finally {
      setDemoLoading(false);
    }
  }

  async function handleMarkdownFileUpload(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (!file) {
      return;
    }
    try {
      const text = await file.text();
      setMarkdown(text);
      setMarkdownOpen(true);
    } catch {
      setCreateError('Não foi possível ler o ficheiro Markdown selecionado.');
    } finally {
      event.target.value = '';
    }
  }

  async function handleCreateSession(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setCreateError(null);
    setCreatedWithWarnings(null);

    const hasMarkdown = markdown.trim().length > 0;
    if (!gmNickname.trim()) {
      setCreateError('Informe o apelido do Mestre.');
      return;
    }
    if (!hasMarkdown && (!title.trim() || !systemName.trim())) {
      setCreateError(
        'Informe o título e o sistema da mesa, ou forneça um roteiro Markdown inicial.',
      );
      return;
    }

    setCreateLoading(true);
    try {
      const created = await createSession({
        ...(title.trim() ? { title: title.trim() } : {}),
        ...(systemName.trim() ? { systemName: systemName.trim() } : {}),
        gmNickname: gmNickname.trim(),
        ...(hasMarkdown ? { markdown } : {}),
      });

      saveStoredSessionAuth({
        token: created.token,
        role: 'gm',
        nickname: created.participant.nickname,
        inviteCode: created.session.inviteCode,
        gmSecret: created.gmSecret,
      });

      if (created.warnings.length > 0) {
        setCreatedWithWarnings({
          inviteCode: created.session.inviteCode,
          warnings: created.warnings,
        });
      } else {
        router.push(`/session/${encodeURIComponent(created.session.inviteCode)}`);
      }
    } catch (error) {
      setCreateError(
        error instanceof ApiClientError
          ? error.message
          : 'Erro ao criar sala. Confirme se o backend está acessível.',
      );
    } finally {
      setCreateLoading(false);
    }
  }

  async function handleJoinSession(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setJoinError(null);

    const code = normalizeInviteCode(inviteCode);
    if (!code) {
      setJoinError('Introduza o código de convite da sala.');
      return;
    }
    if (!nickname.trim()) {
      setJoinError('Introduza o seu apelido para entrar na mesa.');
      return;
    }
    if (joinAsGm && !gmSecret.trim()) {
      setJoinError('Introduza a chave secreta (gmSecret) para entrar como Mestre.');
      return;
    }

    setJoinLoading(true);
    try {
      const joined = await joinSession(code, {
        nickname: nickname.trim(),
        role: joinAsGm ? 'gm' : 'player',
        ...(joinAsGm ? { gmSecret: gmSecret.trim() } : {}),
      });

      saveStoredSessionAuth({
        token: joined.token,
        role: joined.participant.role,
        nickname: joined.participant.nickname,
        inviteCode: code,
        ...(joinAsGm ? { gmSecret: gmSecret.trim() } : {}),
      });

      router.push(`/session/${encodeURIComponent(code)}`);
    } catch (error) {
      setJoinError(
        error instanceof ApiClientError
          ? error.message
          : 'Não foi possível entrar na sala.',
      );
    } finally {
      setJoinLoading(false);
    }
  }

  return (
    <div className="relative min-h-screen overflow-hidden bg-obsidian tactical-grid">
      {/* Subtle ambient atmosphere */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-x-0 top-0 h-[420px]"
        style={{
          background:
            'radial-gradient(ellipse 70% 55% at 50% -10%, rgba(34, 211, 238, 0.14), rgba(16, 185, 129, 0.05) 45%, transparent 78%)',
        }}
      />

      <main className="relative mx-auto max-w-6xl px-4 py-10 sm:px-6 lg:px-8">
        {/* Header */}
        <header className="mb-10 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <div className="mb-3 inline-flex items-center gap-2 rounded-full border border-cyan-400/30 bg-cyan-500/10 px-3 py-1 text-xs font-medium tracking-wider text-cyan-200 uppercase">
              <Radio className="h-3.5 w-3.5 text-cyan-400" />
              Consola de Direção Narrativa em Tempo Real
            </div>
            <h1 className="text-3xl font-semibold tracking-tight text-white sm:text-4xl">
              Scene <span className="text-cyan-400">Pulse</span>
            </h1>
            <p className="mt-2 max-w-2xl text-sm leading-relaxed text-slate-400 sm:text-base">
              Dirija o ritmo da sua mesa com troca instantânea de clima e cenas,
              relógios SVG públicos e ocultos, rolador autoritativo e fluxo{' '}
              <span className="font-mono text-slate-200">Markdown-First</span>{' '}
              compatível com Obsidian.
            </p>
          </div>
          <div className="flex items-center gap-2 text-xs text-slate-400">
            <span className="inline-flex items-center gap-1.5 rounded-md border border-white/10 bg-graphite/90 px-2.5 py-1.5">
              <Shield className="h-3.5 w-3.5 text-emerald-400" />
              Sessão isolada por separador
            </span>
          </div>
        </header>

        {/* 1-Click Demo Banner */}
        <section className="mb-8 rounded-2xl border border-cyan-400/30 bg-gradient-to-br from-graphite via-surface to-[#0e1824] p-6 shadow-[0_0_40px_rgba(34,211,238,0.08)]">
          <div className="flex flex-col gap-5 md:flex-row md:items-center md:justify-between">
            <div className="space-y-2">
              <div className="inline-flex items-center gap-1.5 text-xs font-semibold tracking-wider text-cyan-300 uppercase">
                <Sparkles className="h-3.5 w-3.5" />
                Demonstração Imediata
              </div>
              <h2 className="text-xl font-semibold text-white">
                Iniciar Demo em 1 Clique —{' '}
                <span className="text-cyan-300">Operação Corte de Sinal</span>
              </h2>
              <p className="max-w-2xl text-sm text-slate-300">
                Cria uma mesa pronta com 5 cenas em todos os climas, 3 relógios
                públicos e 2 relógios secretos do Mestre. Abra depois o link de
                jogador num segundo separador para ver o{' '}
                <span className="text-white">Fog of Information</span> em tempo real.
              </p>
              {demoError && (
                <p className="mt-2 rounded-lg border border-rose-500/40 bg-rose-500/10 px-3 py-2 text-xs text-rose-200">
                  {demoError}
                </p>
              )}
            </div>
            <button
              type="button"
              onClick={handleStartDemo}
              disabled={demoLoading}
              className="inline-flex shrink-0 items-center justify-center gap-2 rounded-xl border border-cyan-300/60 bg-cyan-400 px-5 py-3 text-sm font-semibold text-slate-950 shadow-[0_0_24px_rgba(34,211,238,0.3)] transition hover:bg-cyan-300 disabled:cursor-not-allowed disabled:opacity-60"
            >
              <Play className="h-4 w-4 fill-current" />
              {demoLoading ? 'A preparar mesa...' : 'Iniciar Demo em 1 Clique'}
            </button>
          </div>
        </section>

        {/* Main 2-column forms */}
        <div className="grid gap-6 lg:grid-cols-2">
          {/* Join Session Card */}
          <section
            className={`rounded-2xl border bg-graphite/95 p-6 transition ${
              joinFromUrl
                ? 'border-emerald-400/55 shadow-[0_0_32px_rgba(16,185,129,0.12)]'
                : 'border-white/10'
            }`}
          >
            <div className="mb-5 flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <div className="flex h-9 w-9 items-center justify-center rounded-lg border border-emerald-400/30 bg-emerald-500/10 text-emerald-300">
                  <Users className="h-4 w-4" />
                </div>
                <div>
                  <h2 className="text-lg font-semibold text-white">
                    Entrar numa Sala
                  </h2>
                  <p className="text-xs text-slate-400">
                    Use o código de 6 caracteres partilhado pelo Mestre.
                  </p>
                </div>
              </div>
              {joinFromUrl && (
                <span className="rounded-full border border-emerald-400/40 bg-emerald-500/15 px-2.5 py-0.5 text-[11px] font-medium text-emerald-200">
                  Convite detetado
                </span>
              )}
            </div>

            <form onSubmit={handleJoinSession} className="space-y-4">
              <div>
                <label
                  htmlFor="join-invite-code"
                  className="mb-1.5 block text-xs font-medium tracking-wide text-slate-300 uppercase"
                >
                  Código de Convite
                </label>
                <input
                  id="join-invite-code"
                  type="text"
                  maxLength={16}
                  value={inviteCode}
                  onChange={(e) => setInviteCode(e.target.value.toUpperCase())}
                  placeholder="EX: K7P4M9"
                  className="w-full rounded-xl border border-white/10 bg-obsidian px-3.5 py-2.5 font-mono text-sm tracking-widest text-white uppercase placeholder:text-slate-600 focus:border-emerald-400/60 focus:outline-none"
                  required
                />
              </div>

              <div>
                <label
                  htmlFor="join-nickname"
                  className="mb-1.5 block text-xs font-medium tracking-wide text-slate-300 uppercase"
                >
                  Apelido na Mesa
                </label>
                <input
                  id="join-nickname"
                  type="text"
                  maxLength={64}
                  value={nickname}
                  onChange={(e) => setNickname(e.target.value)}
                  placeholder="Ex: Nadia, Vex, Kael..."
                  className="w-full rounded-xl border border-white/10 bg-obsidian px-3.5 py-2.5 text-sm text-white placeholder:text-slate-600 focus:border-emerald-400/60 focus:outline-none"
                  required
                />
              </div>

              <div className="rounded-xl border border-white/10 bg-surface/70 p-3">
                <label className="flex cursor-pointer items-center gap-2.5 text-sm text-slate-200">
                  <input
                    type="checkbox"
                    checked={joinAsGm}
                    onChange={(e) => setJoinAsGm(e.target.checked)}
                    className="h-4 w-4 rounded border-white/20 bg-obsidian text-amber-400 focus:ring-amber-400/40"
                  />
                  <KeyRound className="h-4 w-4 text-amber-400" />
                  <span>Entrar como Mestre (requer chave secreta)</span>
                </label>

                {joinAsGm && (
                  <div className="mt-3">
                    <label
                      htmlFor="join-gm-secret"
                      className="mb-1.5 block text-xs font-medium text-amber-200/90"
                    >
                      Chave Secreta do Mestre (gmSecret)
                    </label>
                    <input
                      id="join-gm-secret"
                      type="password"
                      value={gmSecret}
                      onChange={(e) => setGmSecret(e.target.value)}
                      placeholder="Cole a chave secreta gerada na criação da sala"
                      className="w-full rounded-lg border border-amber-400/30 bg-obsidian px-3 py-2 font-mono text-xs text-white placeholder:text-slate-600 focus:border-amber-400/70 focus:outline-none"
                      required={joinAsGm}
                    />
                  </div>
                )}
              </div>

              {joinError && (
                <div className="rounded-xl border border-rose-500/40 bg-rose-500/10 px-3.5 py-2.5 text-xs text-rose-200">
                  {joinError}
                </div>
              )}

              <button
                type="submit"
                disabled={joinLoading}
                className="inline-flex w-full items-center justify-center gap-2 rounded-xl border border-emerald-400/40 bg-emerald-500/20 px-4 py-2.5 text-sm font-semibold text-emerald-100 transition hover:bg-emerald-500/30 disabled:cursor-not-allowed disabled:opacity-60"
              >
                {joinLoading ? 'A entrar...' : joinAsGm ? 'Entrar como Mestre' : 'Entrar como Jogador'}
                <ArrowRight className="h-4 w-4" />
              </button>
            </form>
          </section>

          {/* Create Session Card */}
          <section className="rounded-2xl border border-white/10 bg-graphite/95 p-6">
            <div className="mb-5 flex items-center gap-2.5">
              <div className="flex h-9 w-9 items-center justify-center rounded-lg border border-cyan-400/30 bg-cyan-500/10 text-cyan-300">
                <Plus className="h-4 w-4" />
              </div>
              <div>
                <h2 className="text-lg font-semibold text-white">
                  Criar Nova Sala
                </h2>
                <p className="text-xs text-slate-400">
                  Comece do zero ou importe um roteiro Markdown-First.
                </p>
              </div>
            </div>

            <form onSubmit={handleCreateSession} className="space-y-4">
              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label
                    htmlFor="create-title"
                    className="mb-1.5 block text-xs font-medium tracking-wide text-slate-300 uppercase"
                  >
                    Título da Mesa
                  </label>
                  <input
                    id="create-title"
                    type="text"
                    maxLength={200}
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    placeholder={
                      markdown.trim()
                        ? 'Opcional (usa o do .md)'
                        : 'Ex: Sombras no Porto'
                    }
                    className="w-full rounded-xl border border-white/10 bg-obsidian px-3.5 py-2.5 text-sm text-white placeholder:text-slate-600 focus:border-cyan-400/60 focus:outline-none"
                  />
                </div>
                <div>
                  <label
                    htmlFor="create-system"
                    className="mb-1.5 block text-xs font-medium tracking-wide text-slate-300 uppercase"
                  >
                    Sistema
                  </label>
                  <input
                    id="create-system"
                    type="text"
                    maxLength={120}
                    value={systemName}
                    onChange={(e) => setSystemName(e.target.value)}
                    placeholder="Ex: Blades in the Dark"
                    className="w-full rounded-xl border border-white/10 bg-obsidian px-3.5 py-2.5 text-sm text-white placeholder:text-slate-600 focus:border-cyan-400/60 focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label
                  htmlFor="create-gm-nickname"
                  className="mb-1.5 block text-xs font-medium tracking-wide text-slate-300 uppercase"
                >
                  Seu Apelido (Mestre)
                </label>
                <input
                  id="create-gm-nickname"
                  type="text"
                  maxLength={64}
                  value={gmNickname}
                  onChange={(e) => setGmNickname(e.target.value)}
                  placeholder="Ex: Mestre"
                  className="w-full rounded-xl border border-white/10 bg-obsidian px-3.5 py-2.5 text-sm text-white placeholder:text-slate-600 focus:border-cyan-400/60 focus:outline-none"
                  required
                />
              </div>

              {/* Expandable Markdown initial script */}
              <div className="rounded-xl border border-white/10 bg-surface/60">
                <button
                  type="button"
                  onClick={() => setMarkdownOpen((prev) => !prev)}
                  className="flex w-full items-center justify-between px-3.5 py-2.5 text-left text-xs font-medium text-slate-200 hover:text-white"
                >
                  <span className="inline-flex items-center gap-2">
                    <FileText className="h-4 w-4 text-cyan-400" />
                    Roteiro Markdown inicial (.md opcional)
                    {markdown.trim().length > 0 && (
                      <span className="rounded bg-cyan-500/20 px-1.5 py-0.5 font-mono text-[10px] text-cyan-200">
                        {markdown.split(/\r?\n/).length} linhas
                      </span>
                    )}
                  </span>
                  {markdownOpen ? (
                    <ChevronUp className="h-4 w-4 text-slate-400" />
                  ) : (
                    <ChevronDown className="h-4 w-4 text-slate-400" />
                  )}
                </button>

                {markdownOpen && (
                  <div className="space-y-2.5 border-t border-white/10 p-3.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-[11px] text-slate-400">
                        Cole o texto abaixo ou carregue um ficheiro{' '}
                        <code className="text-slate-300">.md</code>
                      </span>
                      <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-white/15 bg-graphite px-2.5 py-1 text-xs font-medium text-slate-200 hover:border-cyan-400/50 hover:text-white">
                        <Upload className="h-3.5 w-3.5 text-cyan-400" />
                        Carregar .md
                        <input
                          type="file"
                          accept=".md,.markdown,.txt"
                          onChange={handleMarkdownFileUpload}
                          className="hidden"
                        />
                      </label>
                    </div>
                    <textarea
                      rows={6}
                      value={markdown}
                      onChange={(e) => setMarkdown(e.target.value)}
                      placeholder={`---\ntitle: Minha Operação\nsystem: Forged in the Dark\n---\n\n## Cenas\n- [prep] Briefing | notas: Segredo do contacto\n\n## Relógios\n- [6] Alarme da Torre (public)\n- [4] Traição Oculta (oculto)`}
                      className="w-full rounded-lg border border-white/10 bg-obsidian p-3 font-mono text-xs text-slate-100 placeholder:text-slate-600 focus:border-cyan-400/60 focus:outline-none"
                    />
                  </div>
                )}
              </div>

              {createError && (
                <div className="rounded-xl border border-rose-500/40 bg-rose-500/10 px-3.5 py-2.5 text-xs text-rose-200">
                  {createError}
                </div>
              )}

              {createdWithWarnings && (
                <div className="space-y-3 rounded-xl border border-amber-400/45 bg-amber-500/10 p-3.5">
                  <div className="flex items-start gap-2 text-xs text-amber-100">
                    <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-400" />
                    <div>
                      <p className="font-semibold">
                        Sala criada com {createdWithWarnings.warnings.length}{' '}
                        aviso(s) na importação Markdown:
                      </p>
                      <ul className="mt-1.5 list-disc space-y-1 pl-4 text-amber-200/90">
                        {createdWithWarnings.warnings.map((w, idx) => (
                          <li key={`${w.line}-${w.code}-${idx}`}>
                            <span className="font-mono text-[11px]">
                              L{w.line}:
                            </span>{' '}
                            {w.message}
                          </li>
                        ))}
                      </ul>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      router.push(
                        `/session/${encodeURIComponent(createdWithWarnings.inviteCode)}`,
                      )
                    }
                    className="inline-flex items-center gap-1.5 rounded-lg bg-amber-400 px-3.5 py-1.5 text-xs font-semibold text-slate-950 hover:bg-amber-300"
                  >
                    Entrar na Sala ({createdWithWarnings.inviteCode})
                    <ArrowRight className="h-3.5 w-3.5" />
                  </button>
                </div>
              )}

              <button
                type="submit"
                disabled={createLoading}
                className="inline-flex w-full items-center justify-center gap-2 rounded-xl border border-cyan-400/45 bg-cyan-500/20 px-4 py-2.5 text-sm font-semibold text-cyan-100 transition hover:bg-cyan-500/30 disabled:cursor-not-allowed disabled:opacity-60"
              >
                {createLoading ? 'A criar sala...' : 'Criar Sala como Mestre'}
                <ArrowRight className="h-4 w-4" />
              </button>
            </form>
          </section>
        </div>
      </main>
    </div>
  );
}
