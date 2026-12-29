import React, { useState } from 'react';
import { BookOpen, CheckCircle2, Play, RotateCcw, XCircle } from 'lucide-react';
import { OPENINGS_CATALOG } from '../data/openings';
import type { OpeningVariation } from '../types/chess';

interface OpeningTrainerProps {
  onStartTraining: (opening: OpeningVariation, trainerColor: 'white' | 'black') => void;
}

export const OpeningTrainer: React.FC<OpeningTrainerProps> = ({ onStartTraining }) => {
  const [selectedOpening, setSelectedOpening] = useState<OpeningVariation>(OPENINGS_CATALOG[0]);
  const [trainerColor, setTrainerColor] = useState<'white' | 'black'>('white');

  return (
    <div className="flex flex-col gap-3.5">
      <div className="rounded-lg bg-[#1C1A16] border border-white/8 p-3.5 space-y-3">
        <h3 className="text-xs font-semibold text-[#F2EDE4] flex items-center gap-2">
          <BookOpen className="w-4 h-4 text-[#D4A84F]" />
          <span>Interactive Opening Trainer</span>
        </h3>
        <p className="text-[11px] text-[#B8AFA0] leading-relaxed">
          Select an opening repertoire, choose whether to practice as White or Black, and test your opening recall against Stockfish.
        </p>

        <div className="space-y-1.5">
          <label className="text-[11px] text-[#A89F91]">Choose Opening Variation</label>
          <select
            value={selectedOpening.id}
            onChange={(e) => {
              const found = OPENINGS_CATALOG.find((o) => o.id === e.target.value);
              if (found) setSelectedOpening(found);
            }}
            className="w-full px-2.5 py-2 rounded bg-[#141310] border border-white/10 text-xs text-[#E6DFD3] cursor-pointer"
          >
            {OPENINGS_CATALOG.map((op) => (
              <option key={op.id} value={op.id}>
                {op.eco} — {op.name} ({op.moves.length} plies)
              </option>
            ))}
          </select>
        </div>

        <div className="flex items-center justify-between gap-2">
          <span className="text-xs text-[#B8AFA0]">Practice as</span>
          <div className="flex items-center gap-1 p-0.5 rounded bg-[#141310] border border-white/8">
            <button
              type="button"
              onClick={() => setTrainerColor('white')}
              className={`px-3 py-1 text-[11px] rounded font-medium cursor-pointer ${
                trainerColor === 'white'
                  ? 'bg-[#EFE7D6] text-[#161512] font-semibold'
                  : 'text-[#968E80]'
              }`}
            >
              White
            </button>
            <button
              type="button"
              onClick={() => setTrainerColor('black')}
              className={`px-3 py-1 text-[11px] rounded font-medium cursor-pointer ${
                trainerColor === 'black'
                  ? 'bg-[#3A352C] text-[#F2EDE4] font-semibold'
                  : 'text-[#968E80]'
              }`}
            >
              Black
            </button>
          </div>
        </div>

        <div className="pt-2">
          <div className="text-[11px] text-[#A89F91] mb-1">Key Ideas:</div>
          <ul className="space-y-1">
            {selectedOpening.keyIdeas.map((idea, idx) => (
              <li key={idx} className="text-[11px] text-[#D6CEC0] flex gap-1.5">
                <span className="text-[#D4A84F]">•</span>
                <span>{idea}</span>
              </li>
            ))}
          </ul>
        </div>

        <button
          type="button"
          onClick={() => onStartTraining(selectedOpening, trainerColor)}
          className="w-full mt-2 flex items-center justify-center gap-2 py-2.5 rounded-lg bg-[#D4A84F] hover:bg-[#E0B760] text-[#161512] text-xs font-semibold transition-colors cursor-pointer shadow-sm"
        >
          <Play className="w-4 h-4 fill-current" />
          <span>Start Training Session</span>
        </button>
      </div>
    </div>
  );
};
