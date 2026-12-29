import React from 'react';
import { BookOpen, Play, X } from 'lucide-react';
import type { OpeningVariation } from '../types/chess';

interface OpeningAssistantProps {
  detectedOpening: OpeningVariation | null;
  moveCount: number;
  onPlayVariation: (moves: string[]) => void;
  onDismiss: () => void;
}

export const OpeningAssistant: React.FC<OpeningAssistantProps> = ({
  detectedOpening,
  moveCount,
  onPlayVariation,
  onDismiss,
}) => {
  if (!detectedOpening || moveCount > 12) return null;

  return (
    <div className="rounded-xl bg-gradient-to-r from-[#2B2418] via-[#221E17] to-[#1F1B14] border border-[#D4A84F]/40 p-3.5 shadow-lg flex items-center justify-between gap-3 animate-fadeIn">
      <div className="flex items-center gap-3 min-w-0">
        <div className="w-9 h-9 rounded-lg bg-[#D4A84F]/20 flex items-center justify-center shrink-0 border border-[#D4A84F]/40">
          <BookOpen className="w-4 h-4 text-[#D4A84F]" />
        </div>
        <div className="min-w-0">
          <div className="flex items-center gap-2 text-xs">
            <span className="font-mono-tabular font-bold text-[#D4A84F]">{detectedOpening.eco}</span>
            <span className="text-[#A89F91]">·</span>
            <span className="font-semibold text-[#F2EDE4] truncate">{detectedOpening.name}</span>
          </div>
          <p className="text-[11px] text-[#B8AFA0] truncate mt-0.5">
            {detectedOpening.description}
          </p>
        </div>
      </div>

      <div className="flex items-center gap-2 shrink-0">
        <button
          type="button"
          onClick={() => onPlayVariation(detectedOpening.moves)}
          className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#D4A84F] hover:bg-[#E0B760] text-[#161512] text-xs font-semibold transition-colors cursor-pointer shadow-sm"
        >
          <Play className="w-3.5 h-3.5 fill-current" />
          <span>Play Variation</span>
        </button>
        <button
          type="button"
          onClick={onDismiss}
          className="p-1.5 rounded-md text-[#8E8577] hover:text-[#F2EDE4] hover:bg-white/5 transition-colors cursor-pointer"
          title="Dismiss assistant"
          aria-label="Dismiss assistant"
        >
          <X className="w-4 h-4" />
        </button>
      </div>
    </div>
  );
};
