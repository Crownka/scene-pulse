'use client';

import {
  Activity,
  Clapperboard,
  Clock as ClockIcon,
  Dices,
  EyeOff,
  MessageSquare,
  Send,
} from 'lucide-react';
import { type FormEvent, useEffect, useRef, useState } from 'react';
import {
  EFFECT_LABELS,
  getNarrativeOutcomeMeta,
  parseDiceRollEventPayload,
  POSITION_LABELS,
} from '@/lib/dice';
import { getMoodTheme } from '@/lib/mood';
import { formatEventClockTime } from '@/lib/sessionState';
import type { EventVisibility, SceneMood, SessionEvent } from '@/lib/types';

interface EventFeedProps {
  events: SessionEvent[];
  isGm: boolean;
  connected: boolean;
  onAddNote: (text: string, visibility: EventVisibility) => Promise<void>;
}

function EventItem({ event }: { event: SessionEvent }) {
  const isPrivate = event.visibility === 'gm_only';
  const time = formatEventClockTime(event.createdAt);

  return (
    <article
      className={`rounded-xl border p-3 text-xs transition ${
        isPrivate
          ? 'border-violet-400/35 bg-violet-950/25'
          : 'border-white/10 bg-surface/75'
      }`}
    >
      <div className="mb-1.5 flex items-center justify-between gap-2">
        <div className="flex min-w-0 items-center gap-1.5">
          {event.type === 'dice_roll' && (
            <Dices className="h-3.5 w-3.5 shrink-0 text-cyan-300" />
          )}
          {event.type === 'clock_updated' && (
            <ClockIcon className="h-3.5 w-3.5 shrink-0 text-amber-300" />
          )}
          {event.type === 'scene_changed' && (
            <Clapperboard className="h-3.5 w-3.5 shrink-0 text-emerald-300" />
          )}
          {event.type === 'system_note' && (
            <MessageSquare className="h-3.5 w-3.5 shrink-0 text-slate-300" />
          )}
          <span className="truncate font-semibold text-slate-100">
            {event.actorName}
          </span>
          {isPrivate && (
            <span className="inline-flex items-center gap-1 rounded border border-violet-400/40 bg-violet-500/20 px-1.5 py-0.5 text-[10px] font-semibold text-violet-200">
              <EyeOff className="h-2.5 w-2.5" />
              Só Mestre
            </span>
          )}
        </div>
        <span className="shrink-0 font-mono text-[10px] tabular-nums text-slate-500">
          {time}
        </span>
      </div>

      {/* Body by event type */}
      {event.type === 'dice_roll' && <DiceRollEventBody payload={event.payload} />}
      {event.type === 'clock_updated' && (
        <ClockUpdatedEventBody payload={event.payload} />
      )}
      {event.type === 'scene_changed' && (
        <SceneChangedEventBody payload={event.payload} />
      )}
      {event.type === 'system_note' && (
        <p className="whitespace-pre-wrap leading-relaxed text-slate-200">
          {typeof event.payload.message === 'string'
            ? event.payload.message
            : typeof event.payload.note === 'string'
              ? event.payload.note
              : JSON.stringify(event.payload)}
        </p>
      )}
    </article>
  );
}

function DiceRollEventBody({ payload }: { payload: Record<string, unknown> }) {
  const parsed = parseDiceRollEventPayload(payload);

  if (!parsed) {
    return (
      <p className="font-mono text-[11px] text-slate-300">
        {JSON.stringify(payload)}
      </p>
    );
  }

  if (parsed.kind === 'narrative') {
    const outcomeMeta = getNarrativeOutcomeMeta(parsed.outcome);
    let highlightedOnce = false;

    return (
      <div className="space-y-2">
        {parsed.label && (
          <p className="font-medium text-slate-200">{parsed.label}</p>
        )}

        <div className="flex flex-wrap items-center gap-1.5">
          {parsed.dice.map((die, idx) => {
            const isSelected =
              parsed.outcome === 'critical'
                ? die === 6
                : die === parsed.selectedDie && !highlightedOnce;
            if (isSelected && parsed.outcome !== 'critical') {
              highlightedOnce = true;
            }
            return (
              <span
                key={`${idx}-${die}`}
                className={`inline-flex h-7 w-7 items-center justify-center rounded-md border font-mono text-xs font-bold tabular-nums ${
                  isSelected
                    ? outcomeMeta.dieHighlightClass
                    : 'border-white/10 bg-obsidian text-slate-400'
                }`}
              >
                {die}
              </span>
            );
          })}

          <span
            className={`ml-1 inline-flex items-center rounded-md border px-2 py-0.5 text-[11px] font-semibold ${outcomeMeta.badgeClass}`}
          >
            {outcomeMeta.label}
          </span>
        </div>

        <p className="text-[11px] text-slate-400">
          {parsed.disadvantage ? '0d (desvantagem)' : `${parsed.poolSize}d6`} ·{' '}
          {POSITION_LABELS[parsed.position]} · {EFFECT_LABELS[parsed.effect]}
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-1.5">
      {parsed.label && (
        <p className="font-medium text-slate-200">{parsed.label}</p>
      )}
      <div className="flex flex-wrap items-center gap-1.5">
        <span className="rounded border border-white/10 bg-obsidian px-2 py-0.5 font-mono text-[11px] text-cyan-200">
          {parsed.normalizedExpression}
        </span>
        {parsed.rolls.map((roll, idx) => (
          <span
            key={`${idx}-${roll}`}
            className="inline-flex min-w-[26px] items-center justify-center rounded border border-white/10 bg-obsidian px-1.5 py-0.5 font-mono text-xs font-semibold tabular-nums text-slate-200"
          >
            {roll}
          </span>
        ))}
        <span className="ml-auto font-mono text-sm font-bold tabular-nums text-white">
          = {parsed.total}
        </span>
      </div>
    </div>
  );
}

function ClockUpdatedEventBody({
  payload,
}: {
  payload: Record<string, unknown>;
}) {
  const title =
    typeof payload.clockTitle === 'string'
      ? payload.clockTitle
      : typeof payload.title === 'string'
        ? payload.title
        : 'Relógio';
  const prev =
    typeof payload.previousFilled === 'number' ? payload.previousFilled : null;
  const filled = typeof payload.filled === 'number' ? payload.filled : null;
  const segments =
    typeof payload.segments === 'number' ? payload.segments : null;

  return (
    <p className="text-slate-300">
      Relógio <strong className="text-white">{title}</strong>{' '}
      {prev !== null && filled !== null && segments !== null ? (
        <span className="font-mono text-amber-200 tabular-nums">
          [{prev}/{segments}] → [{filled}/{segments}]
        </span>
      ) : filled !== null && segments !== null ? (
        <span className="font-mono text-amber-200 tabular-nums">
          [{filled}/{segments}]
        </span>
      ) : (
        'atualizado'
      )}
    </p>
  );
}

function SceneChangedEventBody({
  payload,
}: {
  payload: Record<string, unknown>;
}) {
  const title =
    typeof payload.sceneTitle === 'string'
      ? payload.sceneTitle
      : typeof payload.title === 'string'
        ? payload.title
        : 'Cena';
  const rawMood = payload.mood;
  const moodTheme =
    rawMood === 'prep' ||
    rawMood === 'infiltration' ||
    rawMood === 'alert' ||
    rawMood === 'escape'
      ? getMoodTheme(rawMood as SceneMood)
      : null;

  return (
    <div className="flex flex-wrap items-center gap-1.5 text-slate-300">
      <span>Ativou cena</span>
      <strong className="text-white">{title}</strong>
      {moodTheme && (
        <span
          className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-medium ${moodTheme.badgeClass}`}
        >
          {moodTheme.label}
        </span>
      )}
    </div>
  );
}

export function EventFeed({
  events,
  isGm,
  connected,
  onAddNote,
}: EventFeedProps) {
  const [text, setText] = useState('');
  const [gmOnly, setGmOnly] = useState(false);
  const [sending, setSending] = useState(false);
  const scrollEndRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    scrollEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [events.length]);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const trimmed = text.trim();
    if (!trimmed) {
      return;
    }

    setSending(true);
    try {
      await onAddNote(trimmed, isGm && gmOnly ? 'gm_only' : 'public');
      setText('');
    } finally {
      setSending(false);
    }
  }

  return (
    <section className="flex min-h-[380px] flex-col rounded-2xl border border-white/10 bg-graphite/95 p-4">
      <div className="mb-3 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Activity className="h-4 w-4 text-emerald-300" />
          <h2 className="text-xs font-semibold tracking-wider text-slate-100 uppercase">
            Feed Ao Vivo
          </h2>
        </div>
        <span className="font-mono text-[11px] tabular-nums text-slate-500">
          {events.length} evento{events.length === 1 ? '' : 's'}
        </span>
      </div>

      {/* Scrollable timeline */}
      <div className="mb-3 flex-1 space-y-2 overflow-y-auto pr-1 max-h-[460px]">
        {events.length === 0 ? (
          <div className="rounded-xl border border-dashed border-white/10 bg-surface/40 px-3 py-8 text-center text-xs text-slate-500">
            Nenhum evento registrado ainda. Rolagens, trocas de cena e notas
            aparecem aqui em tempo real.
          </div>
        ) : (
          events.map((evt) => <EventItem key={evt.id} event={evt} />)
        )}
        <div ref={scrollEndRef} />
      </div>

      {/* Quick note form */}
      <form
        onSubmit={handleSubmit}
        className="space-y-2 border-t border-white/10 pt-3"
      >
        <div className="flex gap-2">
          <input
            type="text"
            maxLength={2000}
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder="Enviar nota rápida para o feed..."
            className="min-w-0 flex-1 rounded-lg border border-white/10 bg-obsidian px-3 py-1.5 text-xs text-slate-100 placeholder:text-slate-600 focus:border-cyan-400/50 focus:outline-none"
          />
          <button
            type="submit"
            disabled={!connected || sending || !text.trim()}
            className="inline-flex shrink-0 items-center justify-center rounded-lg border border-white/15 bg-panel px-3 py-1.5 text-xs font-semibold text-white transition hover:border-cyan-400/50 hover:bg-white/10 disabled:cursor-not-allowed disabled:opacity-40"
            aria-label="Enviar nota"
          >
            <Send className="h-3.5 w-3.5" />
          </button>
        </div>

        {isGm && (
          <label className="flex cursor-pointer items-center gap-2 text-[11px] text-violet-200">
            <input
              type="checkbox"
              checked={gmOnly}
              onChange={(e) => setGmOnly(e.target.checked)}
              className="h-3.5 w-3.5 rounded border-violet-400/40 bg-obsidian text-violet-400"
            />
            <EyeOff className="h-3 w-3 text-violet-300" />
            Nota privada (Só Mestre)
          </label>
        )}
      </form>
    </section>
  );
}
