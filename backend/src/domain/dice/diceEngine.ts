import { randomInt } from 'node:crypto';
import { z } from 'zod';

export type RngFn = () => number;

export const NARRATIVE_POSITIONS = ['controlled', 'risky', 'desperate'] as const;
export type NarrativePosition = (typeof NARRATIVE_POSITIONS)[number];

export const NARRATIVE_EFFECTS = ['limited', 'standard', 'great'] as const;
export type NarrativeEffect = (typeof NARRATIVE_EFFECTS)[number];

export const NARRATIVE_OUTCOMES = [
  'critical',
  'full_success',
  'partial_success',
  'failure',
] as const;
export type NarrativeOutcome = (typeof NARRATIVE_OUTCOMES)[number];

export const MIN_NARRATIVE_POOL_SIZE = 0;
export const MAX_NARRATIVE_POOL_SIZE = 10;

export const MIN_STANDARD_DICE_COUNT = 1;
export const MAX_STANDARD_DICE_COUNT = 100;
export const MIN_STANDARD_DICE_SIDES = 2;
export const MAX_STANDARD_DICE_SIDES = 1000;
export const MAX_STANDARD_MODIFIER_ABS = 10_000;
export const MAX_DICE_EXPRESSION_LENGTH = 32;

export type DiceEngineErrorCode =
  | 'INVALID_INPUT'
  | 'INVALID_EXPRESSION'
  | 'LIMIT_EXCEEDED'
  | 'INVALID_RNG_VALUE';

export class DiceEngineError extends Error {
  public readonly code: DiceEngineErrorCode;

  constructor(code: DiceEngineErrorCode, message: string) {
    super(message);
    this.name = 'DiceEngineError';
    this.code = code;
  }
}

export const narrativeRollInputSchema = z.object({
  poolSize: z
    .number()
    .int()
    .min(MIN_NARRATIVE_POOL_SIZE)
    .max(MAX_NARRATIVE_POOL_SIZE),
  position: z.enum(NARRATIVE_POSITIONS),
  effect: z.enum(NARRATIVE_EFFECTS),
});

export type NarrativeRollInput = z.infer<typeof narrativeRollInputSchema>;

export interface NarrativeRollResult {
  poolSize: number;
  rolledDiceCount: number;
  dice: number[];
  selectedDie: number;
  disadvantage: boolean;
  outcome: NarrativeOutcome;
  position: NarrativePosition;
  effect: NarrativeEffect;
}

export interface StandardDiceRollResult {
  expression: string;
  normalizedExpression: string;
  count: number;
  sides: number;
  modifier: number;
  rolls: number[];
  subtotal: number;
  total: number;
}

// Linear-time anchored regex (no nested quantifiers, safe against ReDoS).
const STANDARD_DICE_REGEX =
  /^(\d{1,4})?[dD](\d{1,5})(?:\s*([+-])\s*(\d{1,6}))?$/;

function rollDie(sides: number, rng?: RngFn): number {
  if (!rng) {
    return randomInt(1, sides + 1);
  }

  const sample = rng();
  if (typeof sample !== 'number' || !Number.isFinite(sample) || sample < 0 || sample >= 1) {
    throw new DiceEngineError(
      'INVALID_RNG_VALUE',
      `A função RNG deve retornar um número finito no intervalo [0, 1); recebido: ${String(sample)}`,
    );
  }

  return Math.floor(sample * sides) + 1;
}

function classifyNarrativeOutcome(
  poolSize: number,
  dice: readonly number[],
  selectedDie: number,
): NarrativeOutcome {
  if (poolSize >= 2) {
    const sixCount = dice.reduce((acc, value) => (value === 6 ? acc + 1 : acc), 0);
    if (sixCount >= 2) {
      return 'critical';
    }
  }

  if (selectedDie === 6) {
    return 'full_success';
  }

  if (selectedDie >= 4) {
    return 'partial_success';
  }

  return 'failure';
}

export function rollNarrativePool(
  input: NarrativeRollInput,
  rng?: RngFn,
): NarrativeRollResult {
  const parsed = narrativeRollInputSchema.safeParse(input);
  if (!parsed.success) {
    const details = parsed.error.issues
      .map((issue) => `${issue.path.join('.') || 'input'}: ${issue.message}`)
      .join('; ');
    throw new DiceEngineError(
      'INVALID_INPUT',
      `Parâmetros inválidos para rolagem narrativa: ${details}`,
    );
  }

  const { poolSize, position, effect } = parsed.data;
  const disadvantage = poolSize === 0;
  const rolledDiceCount = disadvantage ? 2 : poolSize;

  const dice: number[] = [];
  for (let i = 0; i < rolledDiceCount; i += 1) {
    dice.push(rollDie(6, rng));
  }

  const selectedDie = disadvantage ? Math.min(...dice) : Math.max(...dice);
  const outcome = classifyNarrativeOutcome(poolSize, dice, selectedDie);

  return {
    poolSize,
    rolledDiceCount,
    dice,
    selectedDie,
    disadvantage,
    outcome,
    position,
    effect,
  };
}

export function rollStandardDice(
  expression: string,
  rng?: RngFn,
): StandardDiceRollResult {
  if (typeof expression !== 'string') {
    throw new DiceEngineError(
      'INVALID_EXPRESSION',
      'A expressão de dados deve ser uma string.',
    );
  }

  const trimmed = expression.trim();
  if (trimmed.length === 0) {
    throw new DiceEngineError(
      'INVALID_EXPRESSION',
      'A expressão de dados não pode estar vazia.',
    );
  }

  if (trimmed.length > MAX_DICE_EXPRESSION_LENGTH) {
    throw new DiceEngineError(
      'LIMIT_EXCEEDED',
      `A expressão de dados excede o limite máximo de ${MAX_DICE_EXPRESSION_LENGTH} caracteres.`,
    );
  }

  const match = STANDARD_DICE_REGEX.exec(trimmed);
  if (!match) {
    throw new DiceEngineError(
      'INVALID_EXPRESSION',
      `Expressão de dados inválida: "${trimmed}". Use formatos como "2d20+3", "1d100" ou "3d6-1".`,
    );
  }

  const [, rawCount, rawSides, rawSign, rawModifier] = match;
  const count = rawCount !== undefined ? Number(rawCount) : 1;
  const sides = Number(rawSides);
  const unsignedModifier = rawModifier !== undefined ? Number(rawModifier) : 0;
  const modifier = rawSign === '-' ? -unsignedModifier : unsignedModifier;

  if (!Number.isInteger(count) || count < MIN_STANDARD_DICE_COUNT || count > MAX_STANDARD_DICE_COUNT) {
    throw new DiceEngineError(
      'LIMIT_EXCEEDED',
      `Quantidade de dados (${count}) deve estar entre ${MIN_STANDARD_DICE_COUNT} e ${MAX_STANDARD_DICE_COUNT}.`,
    );
  }

  if (!Number.isInteger(sides) || sides < MIN_STANDARD_DICE_SIDES || sides > MAX_STANDARD_DICE_SIDES) {
    throw new DiceEngineError(
      'LIMIT_EXCEEDED',
      `Quantidade de lados (${sides}) deve estar entre ${MIN_STANDARD_DICE_SIDES} e ${MAX_STANDARD_DICE_SIDES}.`,
    );
  }

  if (!Number.isInteger(modifier) || Math.abs(modifier) > MAX_STANDARD_MODIFIER_ABS) {
    throw new DiceEngineError(
      'LIMIT_EXCEEDED',
      `Modificador (${modifier}) deve estar entre -${MAX_STANDARD_MODIFIER_ABS} e +${MAX_STANDARD_MODIFIER_ABS}.`,
    );
  }

  const rolls: number[] = [];
  let subtotal = 0;
  for (let i = 0; i < count; i += 1) {
    const value = rollDie(sides, rng);
    rolls.push(value);
    subtotal += value;
  }

  const modifierText =
    modifier > 0 ? `+${modifier}` : modifier < 0 ? `${modifier}` : '';

  return {
    expression: trimmed,
    normalizedExpression: `${count}d${sides}${modifierText}`,
    count,
    sides,
    modifier,
    rolls,
    subtotal,
    total: subtotal + modifier,
  };
}
