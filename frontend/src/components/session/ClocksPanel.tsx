'use client';

import { Clock as ClockIcon, Eye, EyeOff, Plus, X } from 'lucide-react';
import { type FormEvent, useState } from 'react';
import type {
  Clock,
  ClockSegments,
  ClockVisibility,
  SceneMood,
} from '@/lib/types';
import { ClockCard } from './ClockCard';

interface ClocksPanelProps {
  clocks: Clock[];
  mood: SceneMood;
  isGm: boolean;
  onCreateClock: (input: {
    title: string;
    segments: ClockSegments;
    visibility: ClockVisibility;
  }) => Promise<void>;
  onTickClock: (clockId: string, delta: 1 | -1) => void;
  onToggleVisibility: (clockId: string) => void;
  onDeleteClock: (clockId: string) => void;
}

export function ClocksPanel({
  clocks,
  mood,
  isGm,
  onCreateClock,
  onTickClock,
  onToggleVisibility,
  onDeleteClock,
}: ClocksPanelProps) {
  const [formOpen, setFormOpen] = useState(false);
  const [title, setTitle] = useState('');
  const [segments, setSegments] = useState<ClockSegments>(6);
  const [visibility, setVisibility] = useState<ClockVisibility>('public');
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!title.trim()) {
      return;
    }
    setSubmitting(true);
    try {
      await onCreateClock({
        title: title.trim(),
        segments,
        visibility,
      });
      setTitle('');
      setSegments(6);
      setVisibility('public');
      setFormOpen(false);
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <section className="rounded-2xl border border-white/10 bg-graphite/95 p-5">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <ClockIcon className="h-4 w-4 text-slate-300" />
          <h2 className="text-sm font-semibold tracking-wider text-slate-100 uppercase">
            Relógios de Progresso e Ameaça
          </h2>
          <span className="rounded-full border border-white/10 bg-surface px-2 py-0.5 font-mono text-[11px] tabular-nums text-slate-400">
            {clocks.length}
          </span>
        </div>

        {isGm && (
          <button
            type="button"
            onClick={() => setFormOpen((prev) => !prev)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-white/15 bg-surface px-3 py-1.5 text-xs font-medium text-slate-100 transition hover:border-white/30 hover:bg-panel"
          >
            {formOpen ? (
              <>
                <X className="h-3.5 w-3.5" />
                Cancelar
              </>
            ) : (
              <>
                <Plus className="h-3.5 w-3.5" />
                Novo Relógio
              </>
            )}
          </button>
        )}
      </div>

      {/* Inline GM clock creator */}
      {isGm && formOpen && (
        <form
          onSubmit={handleSubmit}
          className="mb-5 space-y-3 rounded-xl border border-white/15 bg-obsidian/90 p-4"
        >
          <div>
            <label
              htmlFor="new-clock-title"
              className="mb-1 block text-[11px] font-medium tracking-wide text-slate-400 uppercase"
            >
              Nome do Relógio
            </label>
            <input
              id="new-clock-title"
              type="text"
              maxLength={200}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Ex: Alerta da Segurança Corporativa"
              className="w-full rounded-lg border border-white/10 bg-graphite px-3 py-2 text-sm text-white placeholder:text-slate-600 focus:border-cyan-400/60 focus:outline-none"
              required
            />
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-1.5">
              <span className="mr-1 text-xs text-slate-400">Segmentos:</span>
              {([4, 6, 8] as const).map((seg) => (
                <button
                  key={seg}
                  type="button"
                  onClick={() => setSegments(seg)}
                  className={`rounded-lg border px-3 py-1 font-mono text-xs font-semibold transition ${
                    segments === seg
                      ? 'border-cyan-400/60 bg-cyan-500/20 text-cyan-100'
                      : 'border-white/10 bg-graphite text-slate-300 hover:border-white/25'
                  }`}
                >
                  {seg}
                </button>
              ))}
            </div>

            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setVisibility('public')}
                className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-xs font-medium transition ${
                  visibility === 'public'
                    ? 'border-emerald-400/50 bg-emerald-500/20 text-emerald-100'
                    : 'border-white/10 bg-graphite text-slate-400 hover:text-slate-200'
                }`}
              >
                <Eye className="h-3.5 w-3.5" />
                Público
              </button>
              <button
                type="button"
                onClick={() => setVisibility('hidden')}
                className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-xs font-medium transition ${
                  visibility === 'hidden'
                    ? 'border-violet-400/60 bg-violet-500/20 text-violet-100'
                    : 'border-white/10 bg-graphite text-slate-400 hover:text-slate-200'
                }`}
              >
                <EyeOff className="h-3.5 w-3.5" />
                Oculto (Só Mestre)
              </button>
            </div>
          </div>

          <div className="flex justify-end">
            <button
              type="submit"
              disabled={submitting || !title.trim()}
              className="rounded-lg bg-cyan-400 px-4 py-1.5 text-xs font-semibold text-slate-950 transition hover:bg-cyan-300 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {submitting ? 'Criando...' : 'Criar Relógio'}
            </button>
          </div>
        </form>
      )}

      {clocks.length === 0 ? (
        <div className="rounded-xl border border-dashed border-white/10 bg-surface/40 px-4 py-8 text-center text-xs text-slate-400">
          {isGm
            ? 'Nenhum relógio ativo. Crie um relógio acima ou importe um roteiro Markdown.'
            : 'Nenhum relógio público ativo neste momento.'}
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {clocks.map((clock) => (
            <ClockCard
              key={clock.id}
              clock={clock}
              mood={mood}
              isGm={isGm}
              onTick={onTickClock}
              onToggleVisibility={onToggleVisibility}
              onDelete={onDeleteClock}
            />
          ))}
        </div>
      )}
    </section>
  );
}
