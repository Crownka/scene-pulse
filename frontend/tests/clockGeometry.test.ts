import { describe, expect, it } from 'vitest';
import { buildClockSegmentPaths } from '../src/lib/clockGeometry';

describe('buildClockSegmentPaths (SVG clock geometry)', () => {
  it.each([
    [4, 90],
    [6, 60],
    [8, 45],
  ] as const)(
    'generates %d proportional clockwise SVG segments starting at 12 o’clock',
    (segments, expectedStepDeg) => {
      const gapDeg = 4;
      const paths = buildClockSegmentPaths(segments, 2, { gapDeg });

      expect(paths).toHaveLength(segments);

      for (let i = 0; i < segments; i += 1) {
        const seg = paths[i]!;
        expect(seg.index).toBe(i);
        expect(seg.startAngleDeg).toBeCloseTo(-90 + i * expectedStepDeg + gapDeg / 2);
        expect(seg.endAngleDeg).toBeCloseTo(
          -90 + (i + 1) * expectedStepDeg - gapDeg / 2,
        );
        expect(seg.endAngleDeg - seg.startAngleDeg).toBeCloseTo(
          expectedStepDeg - gapDeg,
        );
        expect(seg.filled).toBe(i < 2);
        expect(seg.pathD.startsWith('M ')).toBe(true);
        expect(seg.pathD).toContain(' A ');
        expect(seg.pathD.endsWith(' Z')).toBe(true);
      }
    },
  );

  it('clamps out-of-bounds filled counts safely between 0 and segments', () => {
    const underflow = buildClockSegmentPaths(6, -3);
    expect(underflow.filter((s) => s.filled)).toHaveLength(0);

    const overflow = buildClockSegmentPaths(4, 99);
    expect(overflow.filter((s) => s.filled)).toHaveLength(4);

    const exact = buildClockSegmentPaths(8, 5);
    expect(exact.filter((s) => s.filled)).toHaveLength(5);
  });

  it('supports solid pie wedges when innerRadius is 0', () => {
    const paths = buildClockSegmentPaths(4, 1, { innerRadius: 0 });
    expect(paths).toHaveLength(4);
    expect(paths[0]?.pathD).toMatch(/^M 50 50 L .+ A 42 42 0 0 1 .+ Z$/);
  });
});
