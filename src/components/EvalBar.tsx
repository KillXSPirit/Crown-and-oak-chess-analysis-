import React from 'react';
import { evalToWhitePercent, formatEvalScore } from '../utils/chessHelpers';

interface EvalBarProps {
  scoreType: 'cp' | 'mate';
  scoreWhite: number;
  orientation: 'white' | 'black';
  layout?: 'vertical' | 'horizontal';
  heightPx?: number;
  compact?: boolean;
}

/**
 * Sculpted evaluation bar mounted on the LEFT side of the chessboard across all screen sizes.
 * Displays crisp tabular advantage score & smooth animated equilibrium balance.
 */
export const EvalBar: React.FC<EvalBarProps> = React.memo(({
  scoreType,
  scoreWhite,
  orientation,
  heightPx,
  compact = false,
}) => {
  const whitePct = evalToWhitePercent(scoreType, scoreWhite);
  const label = formatEvalScore(scoreType, scoreWhite);
  const whiteWinning = scoreWhite >= 0;

  const whiteFillClass =
    orientation === 'white'
      ? 'bg-gradient-to-t from-[#F7F1E2] via-[#EFE7D6] to-[#E5DBC4]'
      : 'bg-gradient-to-b from-[#F7F1E2] via-[#EFE7D6] to-[#E5DBC4]';

  return (
    <div
      className={`relative ${
        compact ? 'w-5' : 'w-6 sm:w-7'
      } rounded-md overflow-hidden bg-[#191713] border border-white/15 flex flex-col shrink-0 select-none shadow-[0_10px_28px_rgba(0,0,0,0.45),inset_0_1px_0_rgba(255,255,255,0.06)]`}
      style={heightPx ? { height: `${heightPx}px` } : undefined}
      aria-label={`Evaluation ${label}`}
      title={`Engine Evaluation: ${label} (${whiteWinning ? 'White' : 'Black'} edge)`}
    >
      {/* Obsidian dark half */}
      <div className="relative w-full h-full bg-gradient-to-b from-[#23201B] via-[#1B1915] to-[#151310]">
        {/* Ivory white advantage fill (GPU-composited scaleY avoids layout reflow) */}
        <div
          className={`absolute inset-0 ${whiteFillClass} transition-transform duration-200 ease-out`}
          style={{
            transformOrigin: orientation === 'white' ? 'bottom center' : 'top center',
            transform: `scaleY(${Math.max(0, Math.min(1, whitePct / 100))}) translateZ(0)`,
          }}
        />
        {/* Crisp 0.00 equilibrium tick */}
        <div className="absolute inset-x-0 top-1/2 h-px bg-[#D4A84F]/70 z-10 shadow-[0_0_6px_rgba(212,168,79,0.5)]" />
      </div>

      {/* High-contrast tabular advantage readout */}
      <span
        className={`absolute inset-x-0 text-center font-mono-tabular ${
          compact ? 'text-[8px]' : 'text-[9.5px]'
        } font-extrabold tracking-tight leading-none z-20 px-0.5 ${
          whiteWinning
            ? orientation === 'white'
              ? 'bottom-1.5 text-[#171511]'
              : 'top-1.5 text-[#171511]'
            : orientation === 'white'
              ? 'top-1.5 text-[#F4EFE4]'
              : 'bottom-1.5 text-[#F4EFE4]'
        }`}
      >
        {label.replace('+', '')}
      </span>
    </div>
  );
});
