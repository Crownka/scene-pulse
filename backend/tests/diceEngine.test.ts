import { describe, expect, it } from 'vitest';
import {
  DiceEngineError,
  rollNarrativePool,
  rollStandardDice,
  type RngFn,
} from '../src/domain/dice/diceEngine.js';

function createDiceSequenceRng(faces: number[], sides = 6): RngFn {
  let index = 0;
  return () => {
    const face = faces[index];
    if (face === undefined) {
      throw new Error(`RNG sequence exhausted at call ${index}`);
    }
    index += 1;
    // Map face in [1..sides] to midpoint of its bucket in [0, 1)
    return (face - 0.5) / sides;
  };
}

describe('diceEngine', () => {
  describe('rollNarrativePool', () => {
    it('rolls 2d6 and selects the lowest die (disadvantage) when poolSize is 0', () => {
      const failureRoll = rollNarrativePool(
        { poolSize: 0, position: 'desperate', effect: 'limited' },
        createDiceSequenceRng([6, 2]),
      );

      expect(failureRoll).toEqual({
        poolSize: 0,
        rolledDiceCount: 2,
        dice: [6, 2],
        selectedDie: 2,
        disadvantage: true,
        outcome: 'failure',
        position: 'desperate',
        effect: 'limited',
      });

      const partialRoll = rollNarrativePool(
        { poolSize: 0, position: 'risky', effect: 'standard' },
        createDiceSequenceRng([5, 4]),
      );
      expect(partialRoll.selectedDie).toBe(4);
      expect(partialRoll.outcome).toBe('partial_success');

      // Double 6 on 0d is full_success, NOT critical (critical requires pool >= 2)
      const doubleSixZeroPool = rollNarrativePool(
        { poolSize: 0, position: 'controlled', effect: 'great' },
        createDiceSequenceRng([6, 6]),
      );
      expect(doubleSixZeroPool.selectedDie).toBe(6);
      expect(doubleSixZeroPool.outcome).toBe('full_success');
    });

    it('classifies failure, partial_success, and full_success for 1d pool', () => {
      const fail = rollNarrativePool(
        { poolSize: 1, position: 'risky', effect: 'standard' },
        createDiceSequenceRng([3]),
      );
      expect(fail.dice).toEqual([3]);
      expect(fail.selectedDie).toBe(3);
      expect(fail.disadvantage).toBe(false);
      expect(fail.outcome).toBe('failure');

      const partial = rollNarrativePool(
        { poolSize: 1, position: 'risky', effect: 'standard' },
        createDiceSequenceRng([5]),
      );
      expect(partial.selectedDie).toBe(5);
      expect(partial.outcome).toBe('partial_success');

      const full = rollNarrativePool(
        { poolSize: 1, position: 'controlled', effect: 'great' },
        createDiceSequenceRng([6]),
      );
      expect(full.selectedDie).toBe(6);
      expect(full.outcome).toBe('full_success');
    });

    it('takes the highest die across 2d..6d pools and detects critical on two or more 6s', () => {
      const fail3d = rollNarrativePool(
        { poolSize: 3, position: 'desperate', effect: 'standard' },
        createDiceSequenceRng([1, 3, 2]),
      );
      expect(fail3d.selectedDie).toBe(3);
      expect(fail3d.outcome).toBe('failure');

      const partial4d = rollNarrativePool(
        { poolSize: 4, position: 'risky', effect: 'limited' },
        createDiceSequenceRng([1, 4, 2, 5]),
      );
      expect(partial4d.selectedDie).toBe(5);
      expect(partial4d.outcome).toBe('partial_success');

      const full5d = rollNarrativePool(
        { poolSize: 5, position: 'controlled', effect: 'standard' },
        createDiceSequenceRng([2, 6, 4, 1, 5]),
      );
      expect(full5d.selectedDie).toBe(6);
      expect(full5d.outcome).toBe('full_success');

      const crit2d = rollNarrativePool(
        { poolSize: 2, position: 'risky', effect: 'great' },
        createDiceSequenceRng([6, 6]),
      );
      expect(crit2d.selectedDie).toBe(6);
      expect(crit2d.outcome).toBe('critical');

      const crit6d = rollNarrativePool(
        { poolSize: 6, position: 'desperate', effect: 'great' },
        createDiceSequenceRng([1, 6, 3, 6, 2, 6]),
      );
      expect(crit6d.rolledDiceCount).toBe(6);
      expect(crit6d.selectedDie).toBe(6);
      expect(crit6d.outcome).toBe('critical');

      const max10d = rollNarrativePool(
        { poolSize: 10, position: 'controlled', effect: 'standard' },
        createDiceSequenceRng([1, 2, 3, 4, 5, 1, 2, 3, 4, 5]),
      );
      expect(max10d.rolledDiceCount).toBe(10);
      expect(max10d.selectedDie).toBe(5);
      expect(max10d.outcome).toBe('partial_success');
    });

    it('rejects out-of-range pool sizes, invalid metadata, and invalid RNG outputs', () => {
      expect(() =>
        rollNarrativePool({ poolSize: -1, position: 'risky', effect: 'standard' }),
      ).toThrowError(DiceEngineError);

      expect(() =>
        rollNarrativePool({ poolSize: 11, position: 'risky', effect: 'standard' }),
      ).toThrowError(DiceEngineError);

      expect(() =>
        rollNarrativePool({ poolSize: 2.5, position: 'risky', effect: 'standard' }),
      ).toThrowError(DiceEngineError);

      expect(() =>
        rollNarrativePool(
          { poolSize: 2, position: 'risky', effect: 'standard' },
          () => 1,
        ),
      ).toThrowError(DiceEngineError);

      expect(() =>
        rollNarrativePool(
          { poolSize: 2, position: 'risky', effect: 'standard' },
          () => -0.01,
        ),
      ).toThrowError(DiceEngineError);
    });

    it('works with the default cryptographic RNG', () => {
      const result = rollNarrativePool({
        poolSize: 4,
        position: 'risky',
        effect: 'standard',
      });
      expect(result.dice).toHaveLength(4);
      for (const die of result.dice) {
        expect(die).toBeGreaterThanOrEqual(1);
        expect(die).toBeLessThanOrEqual(6);
      }
      expect(result.selectedDie).toBe(Math.max(...result.dice));
    });
  });

  describe('rollStandardDice', () => {
    it('evaluates expressions with positive, negative, and omitted modifiers deterministically', () => {
      const r1 = rollStandardDice('2d20+3', createDiceSequenceRng([17, 4], 20));
      expect(r1).toEqual({
        expression: '2d20+3',
        normalizedExpression: '2d20+3',
        count: 2,
        sides: 20,
        modifier: 3,
        rolls: [17, 4],
        subtotal: 21,
        total: 24,
      });

      const r2 = rollStandardDice(' 3D6 - 5 ', createDiceSequenceRng([2, 1, 3], 6));
      expect(r2).toEqual({
        expression: '3D6 - 5',
        normalizedExpression: '3d6-5',
        count: 3,
        sides: 6,
        modifier: -5,
        rolls: [2, 1, 3],
        subtotal: 6,
        total: 1,
      });

      const r3 = rollStandardDice('1d100', createDiceSequenceRng([88], 100));
      expect(r3.normalizedExpression).toBe('1d100');
      expect(r3.rolls).toEqual([88]);
      expect(r3.total).toBe(88);

      const r4 = rollStandardDice('d12-10', createDiceSequenceRng([3], 12));
      expect(r4.normalizedExpression).toBe('1d12-10');
      expect(r4.count).toBe(1);
      expect(r4.total).toBe(-7);
    });

    it('rejects malformed expressions and values exceeding safety limits', () => {
      const invalidExpressions = [
        '',
        '   ',
        'abc',
        '2d',
        '2d6++1',
        '2d6+1+2',
        '0d6',
        '1d1',
        '101d6',
        '1d1001',
        '1d20+10001',
        '1d20-10001',
        '2d6; drop table sessions',
        '1'.repeat(40),
      ];

      for (const expr of invalidExpressions) {
        expect(() => rollStandardDice(expr)).toThrowError(DiceEngineError);
      }
    });

    it('works with the default cryptographic RNG', () => {
      const result = rollStandardDice('2d10+2');
      expect(result.rolls).toHaveLength(2);
      for (const roll of result.rolls) {
        expect(roll).toBeGreaterThanOrEqual(1);
        expect(roll).toBeLessThanOrEqual(10);
      }
      expect(result.total).toBe(result.subtotal + 2);
    });
  });
});
