import { describe, expect, it } from 'vitest';
import {
  EFFECT_LABELS,
  getNarrativeOutcomeMeta,
  parseDiceRollEventPayload,
  POSITION_LABELS,
} from '../src/lib/dice';

describe('dice formatting helpers', () => {
  it('maps all narrative outcomes to clear Portuguese labels and distinct visual classes', () => {
    expect(getNarrativeOutcomeMeta('critical').label).toBe('Crítico');
    expect(getNarrativeOutcomeMeta('full_success').label).toBe('Sucesso Total');
    expect(getNarrativeOutcomeMeta('partial_success').label).toBe(
      'Sucesso Parcial',
    );
    expect(getNarrativeOutcomeMeta('failure').label).toBe('Falha');

    const badges = new Set([
      getNarrativeOutcomeMeta('critical').badgeClass,
      getNarrativeOutcomeMeta('full_success').badgeClass,
      getNarrativeOutcomeMeta('partial_success').badgeClass,
      getNarrativeOutcomeMeta('failure').badgeClass,
    ]);
    expect(badges.size).toBe(4);

    expect(POSITION_LABELS).toEqual({
      controlled: 'Controlada',
      risky: 'Arriscada',
      desperate: 'Desesperada',
    });
    expect(EFFECT_LABELS).toEqual({
      limited: 'Limitado',
      standard: 'Padrão',
      great: 'Ótimo',
    });
  });

  it('parses narrative and standard dice_roll event payloads cleanly', () => {
    const narrative = parseDiceRollEventPayload({
      mode: 'narrative',
      poolSize: 0,
      dice: [6, 2],
      selectedDie: 2,
      disadvantage: true,
      outcome: 'failure',
      position: 'desperate',
      effect: 'limited',
      label: 'Forçar fechadura sem ferramentas',
    });

    expect(narrative).toEqual({
      kind: 'narrative',
      poolSize: 0,
      dice: [6, 2],
      selectedDie: 2,
      disadvantage: true,
      outcome: 'failure',
      position: 'desperate',
      effect: 'limited',
      label: 'Forçar fechadura sem ferramentas',
    });

    const standard = parseDiceRollEventPayload({
      mode: 'standard',
      expression: '2d20+3',
      normalizedExpression: '2d20+3',
      rolls: [14, 7],
      subtotal: 21,
      modifier: 3,
      total: 24,
      label: 'Percepção',
    });

    expect(standard).toEqual({
      kind: 'standard',
      expression: '2d20+3',
      normalizedExpression: '2d20+3',
      rolls: [14, 7],
      subtotal: 21,
      modifier: 3,
      total: 24,
      label: 'Percepção',
    });

    expect(parseDiceRollEventPayload({ unexpected: true })).toBeNull();
  });
});
