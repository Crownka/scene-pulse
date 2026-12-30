import type { ClockSegments } from './types';

export interface ClockSegmentPath {
  index: number;
  startAngleDeg: number;
  endAngleDeg: number;
  filled: boolean;
  pathD: string;
}

export interface ClockGeometryOptions {
  cx?: number;
  cy?: number;
  outerRadius?: number;
  innerRadius?: number;
  gapDeg?: number;
}

function roundCoord(value: number): number {
  return Math.round(value * 1000) / 1000;
}

function polarToCartesian(
  cx: number,
  cy: number,
  radius: number,
  angleDeg: number,
): { x: number; y: number } {
  const rad = (angleDeg * Math.PI) / 180;
  return {
    x: roundCoord(cx + radius * Math.cos(rad)),
    y: roundCoord(cy + radius * Math.sin(rad)),
  };
}

/**
 * Generates clean SVG wedge/annular paths for a 4, 6, or 8 segment narrative clock,
 * starting at 12 o'clock (-90 deg) and filling clockwise.
 */
export function buildClockSegmentPaths(
  segments: ClockSegments,
  filled: number,
  options?: ClockGeometryOptions,
): ClockSegmentPath[] {
  const cx = options?.cx ?? 50;
  const cy = options?.cy ?? 50;
  const outerRadius = options?.outerRadius ?? 42;
  const innerRadius = options?.innerRadius ?? 10;
  const gapDeg = options?.gapDeg ?? 4.5;

  const clampedFilled = Math.max(0, Math.min(segments, Math.floor(filled)));
  const stepDeg = 360 / segments;
  const halfGap = gapDeg / 2;

  const result: ClockSegmentPath[] = [];

  for (let i = 0; i < segments; i += 1) {
    // Start at -90 deg (12 o'clock) and sweep clockwise
    const rawStart = -90 + i * stepDeg;
    const rawEnd = rawStart + stepDeg;
    const startAngleDeg = rawStart + halfGap;
    const endAngleDeg = rawEnd - halfGap;
    const sweepDeg = endAngleDeg - startAngleDeg;
    const largeArcFlag = sweepDeg > 180 ? 1 : 0;

    const outerStart = polarToCartesian(cx, cy, outerRadius, startAngleDeg);
    const outerEnd = polarToCartesian(cx, cy, outerRadius, endAngleDeg);

    let pathD: string;
    if (innerRadius > 0) {
      const innerEnd = polarToCartesian(cx, cy, innerRadius, endAngleDeg);
      const innerStart = polarToCartesian(cx, cy, innerRadius, startAngleDeg);
      pathD = [
        `M ${outerStart.x} ${outerStart.y}`,
        `A ${outerRadius} ${outerRadius} 0 ${largeArcFlag} 1 ${outerEnd.x} ${outerEnd.y}`,
        `L ${innerEnd.x} ${innerEnd.y}`,
        `A ${innerRadius} ${innerRadius} 0 ${largeArcFlag} 0 ${innerStart.x} ${innerStart.y}`,
        'Z',
      ].join(' ');
    } else {
      pathD = [
        `M ${cx} ${cy}`,
        `L ${outerStart.x} ${outerStart.y}`,
        `A ${outerRadius} ${outerRadius} 0 ${largeArcFlag} 1 ${outerEnd.x} ${outerEnd.y}`,
        'Z',
      ].join(' ');
    }

    result.push({
      index: i,
      startAngleDeg,
      endAngleDeg,
      filled: i < clampedFilled,
      pathD,
    });
  }

  return result;
}
