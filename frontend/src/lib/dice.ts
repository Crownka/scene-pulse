import type {
  NarrativeEffect,
  NarrativeOutcome,
  NarrativePosition,
} from './types';

export interface OutcomeDisplayMeta {
  id: NarrativeOutcome;
  label: string;
  badgeClass: string;
  dieHighlightClass: string;
}

export const NARRATIVE_OUTCOME_META: Record<NarrativeOutcome, OutcomeDisplayMeta> =
  {
    critical: {
      id: 'critical',
      label: 'Crítico',
      badgeClass:
        'border-fuchsia-400/50 bg-fuchsia-500/20 text-fuchsia-200 shadow-[0_0_12px_rgba(232,121,249,0.22)]',
      dieHighlightClass: 'border-fuchsia-400/70 bg-fuchsia-500/25 text-fuchsia-100',
    },
    full_success: {
      id: 'full_success',
      label: 'Sucesso Total',
      badgeClass: 'border-emerald-400/50 bg-emerald-500/18 text-emerald-200',
      dieHighlightClass: 'border-emerald-400/70 bg-emerald-500/25 text-emerald-100',
    },
    partial_success: {
      id: 'partial_success',
      label: 'Sucesso Parcial',
      badgeClass: 'border-amber-400/50 bg-amber-500/18 text-amber-200',
      dieHighlightClass: 'border-amber-400/70 bg-amber-500/25 text-amber-100',
    },
    failure: {
      id: 'failure',
      label: 'Falha',
      badgeClass: 'border-rose-400/50 bg-rose-500/18 text-rose-200',
      dieHighlightClass: 'border-rose-400/70 bg-rose-500/25 text-rose-100',
    },
  };

export const POSITION_LABELS: Record<NarrativePosition, string> = {
  controlled: 'Controlada',
  risky: 'Arriscada',
  desperate: 'Desesperada',
};

export const EFFECT_LABELS: Record<NarrativeEffect, string> = {
  limited: 'Limitado',
  standard: 'Padrão',
  great: 'Ótimo',
};

export interface ParsedNarrativeRollPayload {
  kind: 'narrative';
  poolSize: number;
  dice: number[];
  selectedDie: number;
  disadvantage: boolean;
  outcome: NarrativeOutcome;
  position: NarrativePosition;
  effect: NarrativeEffect;
  label?: string;
}

export interface ParsedStandardRollPayload {
  kind: 'standard';
  expression: string;
  normalizedExpression: string;
  rolls: number[];
  subtotal: number;
  modifier: number;
  total: number;
  label?: string;
}

export type ParsedDiceRollPayload =
  | ParsedNarrativeRollPayload
  | ParsedStandardRollPayload
  | null;

export function getNarrativeOutcomeMeta(
  outcome: NarrativeOutcome,
): OutcomeDisplayMeta {
  return NARRATIVE_OUTCOME_META[outcome];
}

export function isNarrativeOutcome(value: unknown): value is NarrativeOutcome {
  return (
    value === 'critical' ||
    value === 'full_success' ||
    value === 'partial_success' ||
    value === 'failure'
  );
}

export function parseDiceRollEventPayload(
  payload: Record<string, unknown>,
): ParsedDiceRollPayload {
  const label = typeof payload.label === 'string' && payload.label.trim().length > 0
    ? payload.label.trim()
    : undefined;

  if (
    Array.isArray(payload.dice) &&
    payload.dice.every((d) => typeof d === 'number') &&
    typeof payload.selectedDie === 'number' &&
    isNarrativeOutcome(payload.outcome)
  ) {
    const position: NarrativePosition =
      payload.position === 'controlled' ||
      payload.position === 'risky' ||
      payload.position === 'desperate'
        ? payload.position
        : 'risky';
    const effect: NarrativeEffect =
      payload.effect === 'limited' ||
      payload.effect === 'standard' ||
      payload.effect === 'great'
        ? payload.effect
        : 'standard';

    return {
      kind: 'narrative',
      poolSize:
        typeof payload.poolSize === 'number' ? payload.poolSize : payload.dice.length,
      dice: payload.dice,
      selectedDie: payload.selectedDie,
      disadvantage: payload.disadvantage === true,
      outcome: payload.outcome,
      position,
      effect,
      label,
    };
  }

  if (
    typeof payload.expression === 'string' &&
    Array.isArray(payload.rolls) &&
    payload.rolls.every((r) => typeof r === 'number') &&
    typeof payload.total === 'number'
  ) {
    return {
      kind: 'standard',
      expression: payload.expression,
      normalizedExpression:
        typeof payload.normalizedExpression === 'string'
          ? payload.normalizedExpression
          : payload.expression,
      rolls: payload.rolls,
      subtotal:
        typeof payload.subtotal === 'number'
          ? payload.subtotal
          : payload.rolls.reduce((acc, n) => acc + n, 0),
      modifier: typeof payload.modifier === 'number' ? payload.modifier : 0,
      total: payload.total,
      label,
    };
  }

  return null;
}
