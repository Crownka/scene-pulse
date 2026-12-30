'use client';

import { buildClockSegmentPaths } from '@/lib/clockGeometry';
import { getMoodTheme } from '@/lib/mood';
import type { ClockSegments, ClockVisibility, SceneMood } from '@/lib/types';

interface ClockSvgProps {
  segments: ClockSegments;
  filled: number;
  mood: SceneMood;
  visibility: ClockVisibility;
  interactive?: boolean;
  size?: number;
  onClick?: () => void;
  title?: string;
}

export function ClockSvg({
  segments,
  filled,
  mood,
  visibility,
  interactive = false,
  size = 104,
  onClick,
  title,
}: ClockSvgProps) {
  const theme = getMoodTheme(mood);
  const paths = buildClockSegmentPaths(segments, filled, {
    cx: 50,
    cy: 50,
    outerRadius: 42,
    innerRadius: 14,
    gapDeg: 4.5,
  });

  const isHidden = visibility === 'hidden';
  const isComplete = filled >= segments;
  const fillColor = isHidden ? '#a78bfa' : theme.clockFillHex;
  const strokeColor = isHidden ? '#c4b5fd' : theme.clockStrokeHex;
  const emptyColor = isHidden ? '#1f1933' : theme.clockEmptyHex;

  const svg = (
    <svg
      width={size}
      height={size}
      viewBox="0 0 100 100"
      className="select-none overflow-visible"
      role="img"
      aria-label={
        title
          ? `${title}: ${filled} de ${segments} segmentos`
          : `Relógio ${filled} de ${segments} segmentos`
      }
    >
      {/* Outer tactical ring */}
      <circle
        cx={50}
        cy={50}
        r={46}
        fill="none"
        stroke={isComplete ? strokeColor : 'rgba(148, 163, 184, 0.22)'}
        strokeWidth={isComplete ? 1.8 : 1.2}
        strokeDasharray={isHidden ? '4 3' : undefined}
        className="transition-all duration-500"
      />

      {/* Segments */}
      {paths.map((seg) => (
        <path
          key={seg.index}
          d={seg.pathD}
          fill={seg.filled ? fillColor : emptyColor}
          fillOpacity={seg.filled ? 0.92 : 0.72}
          stroke={seg.filled ? strokeColor : 'rgba(148, 163, 184, 0.2)'}
          strokeWidth={seg.filled ? 1.1 : 0.8}
          className="transition-all duration-300"
        />
      ))}

      {/* Inner hub with crisp tabular count */}
      <circle
        cx={50}
        cy={50}
        r={12.5}
        fill="#0b0f18"
        stroke="rgba(148, 163, 184, 0.22)"
        strokeWidth={1}
      />
      <text
        x={50}
        y={50}
        textAnchor="middle"
        dominantBaseline="central"
        fill="#f1f5f9"
        fontSize="10.5"
        fontWeight="600"
        className="font-mono tabular-nums"
      >
        {filled}/{segments}
      </text>
    </svg>
  );

  if (!interactive) {
    return <div className="inline-flex items-center justify-center">{svg}</div>;
  }

  return (
    <button
      type="button"
      onClick={onClick}
      disabled={isComplete}
      title={
        isComplete
          ? 'Relógio completo'
          : 'Clique para avançar +1 segmento'
      }
      className="group inline-flex items-center justify-center rounded-full p-1 transition hover:scale-[1.03] focus:outline-none focus:ring-2 focus:ring-white/25 disabled:cursor-default disabled:hover:scale-100"
    >
      {svg}
    </button>
  );
}
