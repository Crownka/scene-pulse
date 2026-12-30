'use client';

import { Dices, EyeOff, Info, Minus, Plus } from 'lucide-react';
import { type FormEvent, useState } from 'react';
import { EFFECT_LABELS, POSITION_LABELS } from '@/lib/dice';
import { getMoodTheme } from '@/lib/mood';
import type {
  NarrativeEffect,
  NarrativePosition,
  SceneMood,
} from '@/lib/types';

export type DiceRollClientInput =
  | {
      mode: 'narrative';
      poolSize: number;
      position: NarrativePosition;
      effect: NarrativeEffect;
      label?: string;
      secret?: boolean;
    }
  | {
      mode: 'standard';
      expression: string;
      label?: string;
      secret?: boolean;
    };

interface DiceRollerProps {
  isGm: boolean;
  connected: boolean;
  currentMood: SceneMood;
  onRoll: (input: DiceRollClientInput) => Promise<void>;
}

const STANDARD_SHORTCUTS = ['1d20', '2d6', '1d100', '3d6+2'] as const;

export function DiceRoller({
  isGm,
  connected,
  currentMood,
  onRoll,
}: DiceRollerProps) {
  const moodTheme = getMoodTheme(currentMood);
  const [tab, setTab] = useState<'narrative' | 'standard'>('narrative');

  // Narrative state
  const [poolSize, setPoolSize] = useState<number>(2);
  const [position, setPosition] = useState<NarrativePosition>('risky');
  const [effect, setEffect] = useState<NarrativeEffect>('standard');

  // Standard state
  const [expression, setExpression] = useState('2d20+3');

  // Shared state
  const [label, setLabel] = useState('');
  const [secret, setSecret] = useState(false);
  const [rolling, setRolling] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setRolling(true);

    try {
      const trimmedLabel = label.trim();
      if (tab === 'narrative') {
        await onRoll({
          mode: 'narrative',
          poolSize,
          position,
          effect,
          ...(trimmedLabel ? { label: trimmedLabel } : {}),
          ...(isGm && secret ? { secret: true } : {}),
        });
      } else {
        if (!expression.trim()) {
          setError('Informe uma expressão de dados (ex: 2d20+3).');
          return;
        }
        await onRoll({
          mode: 'standard',
          expression: expression.trim(),
          ...(trimmedLabel ? { label: trimmedLabel } : {}),
          ...(isGm && secret ? { secret: true } : {}),
        });
      }
      setLabel('');
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Erro ao executar rolagem.',
      );
    } finally {
      setRolling(false);
    }
  }

  return (
    <section className="rounded-2xl border border-white/10 bg-graphite/95 p-4">
      <div className="mb-3 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Dices
            className={`h-4 w-4 transition-colors duration-300 ${moodTheme.iconAccentClass}`}
          />
          <h2 className="text-xs font-semibold tracking-wider text-slate-100 uppercase">
            Rolador Autoritativo
          </h2>
        </div>

        {/* Mode tabs */}
        <div className="inline-flex rounded-lg border border-white/10 bg-obsidian p-0.5 text-[11px] font-medium">
          <button
            type="button"
            onClick={() => {
              setTab('narrative');
              setError(null);
            }}
            className={`rounded-md px-2.5 py-1 transition ${
              tab === 'narrative'
                ? 'bg-panel text-white'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            Narrativo (d6)
          </button>
          <button
            type="button"
            onClick={() => {
              setTab('standard');
              setError(null);
            }}
            className={`rounded-md px-2.5 py-1 transition ${
              tab === 'standard'
                ? 'bg-panel text-white'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            Livre
          </button>
        </div>
      </div>

      <form onSubmit={handleSubmit} className="space-y-3">
        {tab === 'narrative' ? (
          <>
            {/* Pool size selector */}
            <div>
              <div className="mb-1.5 flex items-center justify-between text-[11px] text-slate-400">
                <span className="font-medium tracking-wide uppercase">
                  Reserva de Dados
                </span>
                <span className="font-mono font-semibold text-slate-200">
                  {poolSize}d6
                </span>
              </div>

              <div className="grid grid-cols-7 gap-1">
                {[0, 1, 2, 3, 4, 5, 6].map((n) => (
                  <button
                    key={n}
                    type="button"
                    onClick={() => setPoolSize(n)}
                    className={`rounded-lg border py-1.5 font-mono text-xs font-semibold transition-all duration-300 ${
                      poolSize === n
                        ? moodTheme.poolSelectedClass
                        : 'border-white/10 bg-obsidian text-slate-300 hover:border-white/25'
                    }`}
                  >
                    {n}d
                  </button>
                ))}
              </div>

              <div className="mt-1.5 flex items-center justify-end gap-1.5">
                <span className="text-[10px] text-slate-500">Ajuste fino (0–10d):</span>
                <button
                  type="button"
                  disabled={poolSize <= 0}
                  onClick={() => setPoolSize((prev) => Math.max(0, prev - 1))}
                  className="rounded border border-white/10 bg-obsidian p-1 text-slate-300 hover:border-white/25 disabled:opacity-40"
                  aria-label="Diminuir dados"
                >
                  <Minus className="h-3 w-3" />
                </button>
                <button
                  type="button"
                  disabled={poolSize >= 10}
                  onClick={() => setPoolSize((prev) => Math.min(10, prev + 1))}
                  className="rounded border border-white/10 bg-obsidian p-1 text-slate-300 hover:border-white/25 disabled:opacity-40"
                  aria-label="Aumentar dados"
                >
                  <Plus className="h-3 w-3" />
                </button>
              </div>

              {poolSize === 0 && (
                <div className="mt-2 flex items-start gap-2 rounded-lg border border-amber-400/35 bg-amber-500/10 px-2.5 py-2 text-[11px] text-amber-200">
                  <Info className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-400" />
                  <span>
                    <strong>0d (Desvantagem):</strong> rola{' '}
                    <code className="font-mono">2d6</code> e fica com o{' '}
                    <strong>menor</strong> resultado.
                  </span>
                </div>
              )}
            </div>

            {/* Position */}
            <div>
              <span className="mb-1.5 block text-[11px] font-medium tracking-wide text-slate-400 uppercase">
                Posição
              </span>
              <div className="grid grid-cols-3 gap-1.5">
                {(['controlled', 'risky', 'desperate'] as const).map((pos) => (
                  <button
                    key={pos}
                    type="button"
                    onClick={() => setPosition(pos)}
                    className={`rounded-lg border px-2 py-1.5 text-xs font-medium transition ${
                      position === pos
                        ? pos === 'desperate'
                          ? 'border-rose-400/70 bg-rose-500/20 text-rose-100'
                          : pos === 'risky'
                            ? 'border-amber-400/70 bg-amber-500/20 text-amber-100'
                            : 'border-cyan-400/70 bg-cyan-500/20 text-cyan-100'
                        : 'border-white/10 bg-obsidian text-slate-300 hover:border-white/25'
                    }`}
                  >
                    {POSITION_LABELS[pos]}
                  </button>
                ))}
              </div>
            </div>

            {/* Effect */}
            <div>
              <span className="mb-1.5 block text-[11px] font-medium tracking-wide text-slate-400 uppercase">
                Efeito
              </span>
              <div className="grid grid-cols-3 gap-1.5">
                {(['limited', 'standard', 'great'] as const).map((eff) => (
                  <button
                    key={eff}
                    type="button"
                    onClick={() => setEffect(eff)}
                    className={`rounded-lg border px-2 py-1.5 text-xs font-medium transition ${
                      effect === eff
                        ? 'border-emerald-400/60 bg-emerald-500/20 text-emerald-100'
                        : 'border-white/10 bg-obsidian text-slate-300 hover:border-white/25'
                    }`}
                  >
                    {EFFECT_LABELS[eff]}
                  </button>
                ))}
              </div>
            </div>
          </>
        ) : (
          <div className="space-y-2.5">
            <div>
              <label
                htmlFor="standard-dice-expr"
                className="mb-1 block text-[11px] font-medium tracking-wide text-slate-400 uppercase"
              >
                Expressão de Dados
              </label>
              <input
                id="standard-dice-expr"
                type="text"
                maxLength={32}
                value={expression}
                onChange={(e) => setExpression(e.target.value)}
                placeholder="Ex: 2d20+3, 1d100, 3d6-1"
                className="w-full rounded-lg border border-white/10 bg-obsidian px-3 py-2 font-mono text-sm text-white placeholder:text-slate-600 focus:border-cyan-400/60 focus:outline-none"
              />
            </div>

            <div className="flex flex-wrap gap-1.5">
              {STANDARD_SHORTCUTS.map((preset) => (
                <button
                  key={preset}
                  type="button"
                  onClick={() => setExpression(preset)}
                  className="rounded-md border border-white/10 bg-surface px-2.5 py-1 font-mono text-[11px] text-slate-300 transition hover:border-cyan-400/50 hover:text-white"
                >
                  {preset}
                </button>
              ))}
            </div>
          </div>
        )}

        {/* Action label */}
        <input
          type="text"
          maxLength={160}
          value={label}
          onChange={(e) => setLabel(e.target.value)}
          placeholder="Rótulo opcional (ex: Sabotar antena)"
          className="w-full rounded-lg border border-white/10 bg-obsidian px-3 py-1.5 text-xs text-slate-100 placeholder:text-slate-600 focus:border-cyan-400/50 focus:outline-none"
        />

        {/* Secret roll toggle — GM only */}
        {isGm && (
          <label className="flex cursor-pointer items-center gap-2 text-xs text-violet-200">
            <input
              type="checkbox"
              checked={secret}
              onChange={(e) => setSecret(e.target.checked)}
              className="h-3.5 w-3.5 rounded border-violet-400/40 bg-obsidian text-violet-400"
            />
            <EyeOff className="h-3.5 w-3.5 text-violet-300" />
            Rolagem secreta (Só Mestre)
          </label>
        )}

        {error && (
          <div className="rounded-lg border border-rose-500/40 bg-rose-500/10 px-2.5 py-2 text-[11px] text-rose-200">
            {error}
          </div>
        )}

        <button
          type="submit"
          disabled={!connected || rolling}
          className={`inline-flex w-full items-center justify-center gap-2 rounded-xl border py-2 text-xs font-semibold transition-all duration-300 disabled:cursor-not-allowed disabled:opacity-50 ${moodTheme.rollButtonClass}`}
        >
          <Dices className="h-4 w-4" />
          {rolling
            ? 'Rolando no servidor...'
            : tab === 'narrative'
              ? `Rolar ${poolSize === 0 ? '0d (2d6 menor)' : `${poolSize}d6`}`
              : `Rolar ${expression.trim() || 'dados'}`}
        </button>
      </form>
    </section>
  );
}
