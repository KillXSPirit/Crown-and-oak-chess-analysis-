import React from 'react';
import { Clock, Flag } from 'lucide-react';
import { formatClockMs } from '../utils/timeControls';

interface ChessClockProps {
  remainingMs: number;
  active: boolean;
  flagged: boolean;
  sideLabel: string;
}

export const ChessClock: React.FC<ChessClockProps> = ({
  remainingMs,
  active,
  flagged,
  sideLabel,
}) => {
  const isCritical = remainingMs > 0 && remainingMs < 10_000;
  const isLow = remainingMs > 0 && remainingMs < 30_000;

  return (
    <div
      className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md border font-mono-tabular text-xs font-bold tracking-tight shrink-0 transition-colors ${
        flagged
          ? 'bg-red-950/90 border-red-500 text-red-200'
          : isCritical && active
            ? 'bg-red-900/80 border-red-400 text-red-100 animate-pulse'
            : active
              ? isLow
                ? 'bg-amber-950/85 border-amber-400/80 text-amber-200'
                : 'bg-[#F2EDE4] border-[#D4A84F] text-[#141310] shadow-sm'
              : 'bg-[#181612] border-white/10 text-[#9E9689]'
      }`}
      aria-label={`${sideLabel} clock: ${flagged ? 'flagged' : formatClockMs(remainingMs)}`}
    >
      {flagged ? (
        <Flag className="w-3 h-3 text-red-400 shrink-0" />
      ) : (
        <Clock className={`w-3 h-3 shrink-0 ${active && !isLow ? 'text-[#7A5B1A]' : ''}`} />
      )}
      <span>{flagged ? '0:00.0' : formatClockMs(remainingMs)}</span>
    </div>
  );
};
