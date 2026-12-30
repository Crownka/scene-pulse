'use client';

import { CheckCircle2, Eye, EyeOff, Minus, Plus, Trash2 } from 'lucide-react';
import type { Clock, SceneMood } from '@/lib/types';
import { ClockSvg } from './ClockSvg';

interface ClockCardProps {
  clock: Clock;
  mood: SceneMood;
  isGm: boolean;
  onTick?: (clockId: string, delta: 1 | -1) => void;
  onToggleVisibility?: (clockId: string) => void;
  onDelete?: (clockId: string) => void;
}

export function ClockCard({
  clock,
  mood,
  isGm,
  onTick,
  onToggleVisibility,
  onDelete,
}: ClockCardProps) {
  const isHidden = clock.visibility === 'hidden';
  const isComplete = clock.filled >= clock.segments;

  return (
    <div
      className={`flex flex-col justify-between rounded-xl border p-4 transition-all duration-300 ${
        isHidden
          ? 'border-violet-400/35 bg-[#151225]/90'
          : isComplete
            ? 'border-emerald-400/35 bg-surface/95'
            : 'border-white/10 bg-surface/85 hover:border-white/15'
      }`}
    >
      {/* Header badges */}
      <div className="mb-3 flex items-start justify-between gap-2.5">
        <div className="min-w-0 flex-1">
          <h3
            className="line-clamp-2 min-h-[2.5rem] text-sm font-semibold leading-snug text-slate-100"
            title={clock.title}
          >
            {clock.title}
          </h3>
          <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
            <span className="font-mono text-[11px] tabular-nums text-slate-400">
              [{clock.filled}/{clock.segments}]
            </span>
            {isComplete && (
              <span className="inline-flex items-center gap-1 rounded border border-emerald-400/35 bg-emerald-500/15 px-1.5 py-0.5 text-[10px] font-medium text-emerald-200">
                <CheckCircle2 className="h-3 w-3" />
                Completo
              </span>
            )}
            {isHidden && (
              <span className="inline-flex items-center gap-1 rounded border border-violet-400/40 bg-violet-500/20 px-1.5 py-0.5 text-[10px] font-semibold tracking-wide text-violet-200 uppercase">
                <EyeOff className="h-3 w-3" />
                Só Mestre
              </span>
            )}
          </div>
        </div>

        {isGm && (
          <div className="flex shrink-0 items-center gap-1">
            <button
              type="button"
              onClick={() => onToggleVisibility?.(clock.id)}
              title={
                isHidden
                  ? 'Tornar público para jogadores'
                  : 'Ocultar dos jogadores (Só Mestre)'
              }
              className={`rounded-lg border p-1.5 text-xs transition ${
                isHidden
                  ? 'border-violet-400/40 bg-violet-500/15 text-violet-200 hover:bg-violet-500/25'
                  : 'border-white/10 bg-graphite text-slate-300 hover:border-white/25 hover:text-white'
              }`}
            >
              {isHidden ? (
                <EyeOff className="h-3.5 w-3.5" />
              ) : (
                <Eye className="h-3.5 w-3.5" />
              )}
            </button>
            <button
              type="button"
              onClick={() => onDelete?.(clock.id)}
              title="Apagar relógio"
              className="rounded-lg border border-white/10 bg-graphite p-1.5 text-slate-400 transition hover:border-rose-400/40 hover:bg-rose-500/15 hover:text-rose-200"
            >
              <Trash2 className="h-3.5 w-3.5" />
            </button>
          </div>
        )}
      </div>

      {/* SVG Clock */}
      <div className="my-2 flex justify-center">
        <ClockSvg
          segments={clock.segments}
          filled={clock.filled}
          mood={mood}
          visibility={clock.visibility}
          interactive={isGm}
          title={clock.title}
          onClick={() => {
            if (isGm && !isComplete) {
              onTick?.(clock.id, 1);
            }
          }}
        />
      </div>

      {/* GM tick controls */}
      {isGm && (
        <div className="mt-3 grid grid-cols-2 gap-2">
          <button
            type="button"
            disabled={clock.filled <= 0}
            onClick={() => onTick?.(clock.id, -1)}
            className="inline-flex items-center justify-center gap-1 rounded-lg border border-white/10 bg-graphite py-1.5 text-xs font-medium text-slate-200 transition hover:border-white/25 hover:bg-panel disabled:cursor-not-allowed disabled:opacity-40"
          >
            <Minus className="h-3.5 w-3.5" />
            -1
          </button>
          <button
            type="button"
            disabled={isComplete}
            onClick={() => onTick?.(clock.id, 1)}
            className="inline-flex items-center justify-center gap-1 rounded-lg border border-white/15 bg-panel py-1.5 text-xs font-semibold text-white transition hover:border-white/30 hover:bg-white/10 disabled:cursor-not-allowed disabled:opacity-40"
          >
            <Plus className="h-3.5 w-3.5" />
            +1
          </button>
        </div>
      )}
    </div>
  );
}
