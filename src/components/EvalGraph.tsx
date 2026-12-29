import React, { useId, useMemo, useState } from 'react';
import { scoreToWinPercent } from '../utils/gameReview';

interface EvalGraphProps {
  evalHistory: number[]; // centipawn scores from white's perspective
  currentPly: number;
  onSelectPly: (ply: number) => void;
  moveDots?: Record<number, { color: string; label: string }>;
}

export const EvalGraph: React.FC<EvalGraphProps> = React.memo(({ evalHistory, currentPly, onSelectPly, moveDots }) => {
  const [hoverPly, setHoverPly] = useState<number | null>(null);
  const [mode, setMode] = useState<'eval' | 'win'>('eval');
  const gradId = useId().replace(/:/g, '');

  const geometry = useMemo(() => {
    if (evalHistory.length === 0) return null;
    const width = 420;
    const height = 92;
    const paddingX = 8;
    const paddingY = 8;
    const graphWidth = width - paddingX * 2;
    const graphHeight = height - paddingY * 2;

    const minVal = mode === 'eval' ? -600 : 0;
    const maxVal = mode === 'eval' ? 600 : 100;

    const points = evalHistory.map((cp, idx) => {
      const value = mode === 'eval' ? cp : scoreToWinPercent('cp', cp);
      const clamped = Math.max(minVal, Math.min(maxVal, value));
      const x =
        evalHistory.length === 1
          ? paddingX + graphWidth / 2
          : paddingX + (idx / (evalHistory.length - 1)) * graphWidth;
      const normalized = (clamped - minVal) / (maxVal - minVal);
      const y = paddingY + graphHeight - normalized * graphHeight;
      return { x, y, cp, winPct: scoreToWinPercent('cp', cp), ply: idx };
    });

    const zeroVal = mode === 'eval' ? 0 : 50;
    const zeroNormalized = (zeroVal - minVal) / (maxVal - minVal);
    const zeroY = paddingY + graphHeight - zeroNormalized * graphHeight;

    const linePath = points.reduce((acc, pt, idx) => {
      return idx === 0 ? `M ${pt.x.toFixed(1)} ${pt.y.toFixed(1)}` : `${acc} L ${pt.x.toFixed(1)} ${pt.y.toFixed(1)}`;
    }, '');

    const areaPath =
      points.length > 0
        ? `${linePath} L ${points[points.length - 1].x.toFixed(1)} ${zeroY.toFixed(1)} L ${points[0].x.toFixed(1)} ${zeroY.toFixed(1)} Z`
        : '';

    return { width, height, paddingX, paddingY, graphWidth, zeroY, points, linePath, areaPath };
  }, [evalHistory, mode]);

  if (!geometry) return null;

  const inspectPly = hoverPly ?? currentPly;
  const inspectedPt = geometry.points.find((p) => p.ply === inspectPly) ?? geometry.points[geometry.points.length - 1];
  const inspectedLabel = inspectedPt
    ? mode === 'eval'
      ? `${inspectedPt.cp >= 0 ? '+' : ''}${(inspectedPt.cp / 100).toFixed(2)}`
      : `${inspectedPt.winPct.toFixed(0)}% W`
    : mode === 'eval'
      ? '0.00'
      : '50% W';
  const inspectedDot = moveDots?.[inspectPly];

  return (
    <div className="rounded-xl bg-[#191713]/95 border border-white/10 p-3 shadow-[0_8px_24px_rgba(0,0,0,0.28)]">
      <div className="flex items-center justify-between gap-2 text-[11px] text-[#A89F91] mb-2">
        <div className="flex items-center gap-2 min-w-0">
          <span className="font-medium text-[#D8D0C2] whitespace-nowrap">Evaluation</span>
          <div className="inline-flex items-center p-0.5 rounded bg-[#12110E] border border-white/8 text-[10px]">
            <button
              type="button"
              onClick={() => setMode('eval')}
              className={`px-1.5 py-0.5 rounded cursor-pointer ${mode === 'eval' ? 'bg-[#2D2922] text-[#E6BC64] font-semibold' : 'text-[#8E8577]'}`}
            >
              Eval
            </button>
            <button
              type="button"
              onClick={() => setMode('win')}
              className={`px-1.5 py-0.5 rounded cursor-pointer ${mode === 'win' ? 'bg-[#2D2922] text-[#E6BC64] font-semibold' : 'text-[#8E8577]'}`}
            >
              Win %
            </button>
          </div>
        </div>
        <span className="font-mono-tabular text-[#9E9689] truncate">
          <span className={inspectedPt && inspectedPt.cp >= 0 ? 'text-[#F2EDE4] font-semibold' : 'text-[#D4A84F] font-semibold'}>
            {inspectedLabel}
          </span>
          <span className="mx-1.5 text-[#5D564A]">·</span>
          <span>
            {inspectedDot ? inspectedDot.label : hoverPly !== null ? `Ply ${hoverPly}` : `${evalHistory.length} pos`}
          </span>
        </span>
      </div>

      <div className="relative w-full h-[92px] bg-[#12110E] rounded-lg border border-white/8 overflow-hidden">
        <svg
          viewBox={`0 0 ${geometry.width} ${geometry.height}`}
          className="w-full h-full block"
          onMouseLeave={() => setHoverPly(null)}
        >
          <defs>
            <linearGradient id={`evalArea-${gradId}`} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#F5EFE0" stopOpacity="0.34" />
              <stop offset="50%" stopColor="#D4A84F" stopOpacity="0.16" />
              <stop offset="100%" stopColor="#7C5C24" stopOpacity="0.28" />
            </linearGradient>
          </defs>

          <rect
            x={geometry.paddingX}
            y={geometry.paddingY}
            width={geometry.graphWidth}
            height={Math.max(0, geometry.zeroY - geometry.paddingY)}
            fill="rgba(255,255,255,0.025)"
          />

          {geometry.areaPath && <path d={geometry.areaPath} fill={`url(#evalArea-${gradId})`} />}

          <line
            x1={geometry.paddingX}
            y1={geometry.zeroY}
            x2={geometry.width - geometry.paddingX}
            y2={geometry.zeroY}
            stroke="rgba(212,168,79,0.28)"
            strokeDasharray="3 3"
          />

          <path
            d={geometry.linePath}
            fill="none"
            stroke="#D4A84F"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
          />

          {inspectedPt && (
            <line
              x1={inspectedPt.x}
              y1={geometry.paddingY}
              x2={inspectedPt.x}
              y2={geometry.height - geometry.paddingY}
              stroke="rgba(242,237,228,0.22)"
              strokeWidth="1"
            />
          )}

          {geometry.points.map((pt) => {
            const isSelected = pt.ply === currentPly;
            const isHovered = pt.ply === hoverPly;
            const dot = moveDots?.[pt.ply];
            return (
              <g
                key={pt.ply}
                className="cursor-pointer"
                onMouseEnter={() => setHoverPly(pt.ply)}
                onClick={() => onSelectPly(pt.ply)}
              >
                <circle cx={pt.x} cy={pt.y} r={9} fill="transparent" />
                {isSelected && (
                  <circle cx={pt.x} cy={pt.y} r={7.5} fill="rgba(212,168,79,0.22)" />
                )}
                <circle
                  cx={pt.x}
                  cy={pt.y}
                  r={isSelected ? 4.4 : isHovered ? 3.8 : dot ? 3.2 : 2.1}
                  fill={isSelected ? '#F7F3EB' : dot ? dot.color : isHovered ? '#F2C94C' : '#D4A84F'}
                  stroke={isSelected || dot ? '#141310' : 'none'}
                  strokeWidth={1.1}
                />
              </g>
            );
          })}
        </svg>
      </div>
    </div>
  );
});
