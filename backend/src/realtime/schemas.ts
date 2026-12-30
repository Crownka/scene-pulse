import { z } from 'zod';
import {
  MAX_DICE_EXPRESSION_LENGTH,
  MAX_NARRATIVE_POOL_SIZE,
  MIN_NARRATIVE_POOL_SIZE,
  NARRATIVE_EFFECTS,
  NARRATIVE_POSITIONS,
} from '../domain/dice/diceEngine.js';
import { clockSegmentsSchema } from '../domain/markdown/parseCampaignMarkdown.js';
import {
  CLOCK_VISIBILITIES,
  EVENT_VISIBILITIES,
  SCENE_MOODS,
} from '../domain/session/types.js';

export const sceneActivatePayloadSchema = z.object({
  sceneId: z.string().trim().min(1),
});

export const moodSetPayloadSchema = z.object({
  mood: z.enum(SCENE_MOODS),
});

export const clockCreatePayloadSchema = z.object({
  title: z.string().trim().min(1).max(200),
  segments: clockSegmentsSchema,
  visibility: z.enum(CLOCK_VISIBILITIES).default('public'),
});

export const clockTickPayloadSchema = z.object({
  clockId: z.string().trim().min(1),
  delta: z.union([z.literal(1), z.literal(-1)]),
});

export const clockToggleVisibilityPayloadSchema = z.object({
  clockId: z.string().trim().min(1),
});

export const clockDeletePayloadSchema = z.object({
  clockId: z.string().trim().min(1),
});

export const diceRollPayloadSchema = z.discriminatedUnion('mode', [
  z.object({
    mode: z.literal('narrative'),
    poolSize: z
      .number()
      .int()
      .min(MIN_NARRATIVE_POOL_SIZE)
      .max(MAX_NARRATIVE_POOL_SIZE),
    position: z.enum(NARRATIVE_POSITIONS),
    effect: z.enum(NARRATIVE_EFFECTS),
    label: z.string().trim().max(160).optional(),
    secret: z.boolean().optional(),
  }),
  z.object({
    mode: z.literal('standard'),
    expression: z.string().trim().min(1).max(MAX_DICE_EXPRESSION_LENGTH),
    label: z.string().trim().max(160).optional(),
    secret: z.boolean().optional(),
  }),
]);

export const noteAddPayloadSchema = z.object({
  text: z.string().trim().min(1).max(2000),
  visibility: z.enum(EVENT_VISIBILITIES).optional(),
});
