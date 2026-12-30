import type { SceneMood } from './types';

export interface MoodTheme {
  id: SceneMood;
  label: string;
  shortLabel: string;
  description: string;
  accentHex: string;
  accentGlowRgba: string;
  topBarClass: string;
  badgeClass: string;
  dotClass: string;
  activeBorderClass: string;
  buttonActiveClass: string;
  poolSelectedClass: string;
  rollButtonClass: string;
  iconAccentClass: string;
  clockStrokeHex: string;
  clockFillHex: string;
  clockEmptyHex: string;
}

export const MOOD_ORDER: readonly SceneMood[] = [
  'prep',
  'infiltration',
  'alert',
  'escape',
] as const;

export const MOOD_THEMES: Record<SceneMood, MoodTheme> = {
  prep: {
    id: 'prep',
    label: 'Preparação',
    shortLabel: 'PREP',
    description: 'Planejamento calmo, coleta de pistas e briefing tático.',
    accentHex: '#22d3ee',
    accentGlowRgba: 'rgba(34, 211, 238, 0.16)',
    topBarClass: 'from-cyan-500/80 via-sky-400/70 to-slate-400/50',
    badgeClass:
      'border-cyan-400/40 bg-cyan-500/15 text-cyan-200 shadow-[0_0_16px_rgba(34,211,238,0.18)]',
    dotClass: 'bg-cyan-400',
    activeBorderClass:
      'border-cyan-400/45 shadow-[0_0_30px_rgba(34,211,238,0.12)]',
    buttonActiveClass:
      'border-cyan-400/70 bg-cyan-500/20 text-cyan-100 shadow-[0_0_18px_rgba(34,211,238,0.2)]',
    poolSelectedClass:
      'border-cyan-400/75 bg-cyan-500/20 text-cyan-100 shadow-[0_0_14px_rgba(34,211,238,0.18)]',
    rollButtonClass:
      'border-cyan-400/60 bg-cyan-500/22 text-cyan-100 shadow-[0_0_20px_rgba(34,211,238,0.16)] hover:bg-cyan-500/32',
    iconAccentClass: 'text-cyan-300',
    clockStrokeHex: '#38bdf8',
    clockFillHex: '#22d3ee',
    clockEmptyHex: '#182234',
  },
  infiltration: {
    id: 'infiltration',
    label: 'Infiltração',
    shortLabel: 'INFILTRAÇÃO',
    description: 'Tensão furtiva, silêncio operacional e movimentos calculados.',
    accentHex: '#10b981',
    accentGlowRgba: 'rgba(16, 185, 129, 0.17)',
    topBarClass: 'from-emerald-500/85 via-teal-400/75 to-emerald-700/50',
    badgeClass:
      'border-emerald-400/40 bg-emerald-500/15 text-emerald-200 shadow-[0_0_16px_rgba(16,185,129,0.2)]',
    dotClass: 'bg-emerald-400',
    activeBorderClass:
      'border-emerald-400/45 shadow-[0_0_30px_rgba(16,185,129,0.14)]',
    buttonActiveClass:
      'border-emerald-400/70 bg-emerald-500/20 text-emerald-100 shadow-[0_0_18px_rgba(16,185,129,0.22)]',
    poolSelectedClass:
      'border-emerald-400/75 bg-emerald-500/20 text-emerald-100 shadow-[0_0_14px_rgba(16,185,129,0.2)]',
    rollButtonClass:
      'border-emerald-400/60 bg-emerald-500/22 text-emerald-100 shadow-[0_0_20px_rgba(16,185,129,0.18)] hover:bg-emerald-500/32',
    iconAccentClass: 'text-emerald-300',
    clockStrokeHex: '#34d399',
    clockFillHex: '#10b981',
    clockEmptyHex: '#132620',
  },
  alert: {
    id: 'alert',
    label: 'Alerta',
    shortLabel: 'ALERTA',
    description: 'Ameaça ativa, patrulhas mobilizadas e pressão crescente.',
    accentHex: '#f59e0b',
    accentGlowRgba: 'rgba(245, 158, 11, 0.18)',
    topBarClass: 'from-amber-500/90 via-orange-400/80 to-amber-700/50',
    badgeClass:
      'border-amber-400/45 bg-amber-500/15 text-amber-200 shadow-[0_0_18px_rgba(245,158,11,0.22)]',
    dotClass: 'bg-amber-400',
    activeBorderClass:
      'border-amber-400/50 shadow-[0_0_32px_rgba(245,158,11,0.15)]',
    buttonActiveClass:
      'border-amber-400/75 bg-amber-500/20 text-amber-100 shadow-[0_0_18px_rgba(245,158,11,0.25)]',
    poolSelectedClass:
      'border-amber-400/80 bg-amber-500/22 text-amber-100 shadow-[0_0_14px_rgba(245,158,11,0.22)]',
    rollButtonClass:
      'border-amber-400/65 bg-amber-500/22 text-amber-100 shadow-[0_0_20px_rgba(245,158,11,0.2)] hover:bg-amber-500/32',
    iconAccentClass: 'text-amber-300',
    clockStrokeHex: '#fbbf24',
    clockFillHex: '#f59e0b',
    clockEmptyHex: '#2a2013',
  },
  escape: {
    id: 'escape',
    label: 'Fuga',
    shortLabel: 'FUGA',
    description: 'Urgência máxima, extração sob fogo e decisões sem retorno.',
    accentHex: '#f43f5e',
    accentGlowRgba: 'rgba(244, 63, 94, 0.2)',
    topBarClass: 'from-rose-600/95 via-red-500/85 to-rose-800/55',
    badgeClass:
      'border-rose-400/50 bg-rose-500/18 text-rose-200 shadow-[0_0_20px_rgba(244,63,94,0.26)]',
    dotClass: 'bg-rose-500',
    activeBorderClass:
      'border-rose-500/55 shadow-[0_0_34px_rgba(244,63,94,0.18)]',
    buttonActiveClass:
      'border-rose-400/80 bg-rose-500/22 text-rose-100 shadow-[0_0_20px_rgba(244,63,94,0.28)]',
    poolSelectedClass:
      'border-rose-400/80 bg-rose-500/24 text-rose-100 shadow-[0_0_14px_rgba(244,63,94,0.24)]',
    rollButtonClass:
      'border-rose-400/65 bg-rose-500/24 text-rose-100 shadow-[0_0_22px_rgba(244,63,94,0.24)] hover:bg-rose-500/34',
    iconAccentClass: 'text-rose-300',
    clockStrokeHex: '#fb7185',
    clockFillHex: '#f43f5e',
    clockEmptyHex: '#2b141a',
  },
};

export function getMoodTheme(mood: SceneMood): MoodTheme {
  return MOOD_THEMES[mood];
}
