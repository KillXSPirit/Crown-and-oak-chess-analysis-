import React from 'react';
import {
  ChevronFirst,
  ChevronLast,
  ChevronLeft,
  ChevronRight,
  Eraser,
  FlipVertical2,
  Redo2,
  RotateCcw,
  Undo2,
} from 'lucide-react';
import type { MoveClassification, MoveRecord, RealMoveEval } from '../types/chess';
import {
  CLASSIFICATION_META,
  classifyEvaluatedMove,
  isMoveInBookOnly,
  type ReviewedMove,
} from '../utils/gameReview';
import { ClassificationIcon } from './ClassificationBadge';

interface MoveHistoryPanelProps {
  moves: MoveRecord[];
  reviewedMoves?: ReviewedMove[];
  liveEvalsByPly?: Map<number, RealMoveEval>;
  currentPly: number;
  canUndo: boolean;
  canRedo: boolean;
  onGoToPly: (ply: number) => void;
  onUndo: () => void;
  onRedo: () => void;
  onRestart: () => void;
  onFlipBoard: () => void;
  onClearBoard: () => void;
}

export const MoveHistoryPanel: React.FC<MoveHistoryPanelProps> = ({
  moves,
  reviewedMoves,
  liveEvalsByPly,
  currentPly,
  canUndo,
  canRedo,
  onGoToPly,
  onUndo,
  onRedo,
  onRestart,
  onFlipBoard,
  onClearBoard,
}) => {
  const sanList = moves.map((m) => m.san);
  const reviewedByPly = new Map<number, ReviewedMove>();
  reviewedMoves?.forEach((rm) => reviewedByPly.set(rm.ply, rm));

  const getBadgeForMove = (m: MoveRecord, idx: number): { cls: MoveClassification; symbol: string } | null => {
    const rev = reviewedByPly.get(m.ply);
    if (rev && rev.fenAfter === m.fenAfter) {
      return { cls: rev.classification, symbol: CLASSIFICATION_META[rev.classification].symbol };
    }
    if (liveEvalsByPly) {
      const eb = liveEvalsByPly.get(m.ply - 1);
      const ea = liveEvalsByPly.get(m.ply);
      if (
        eb &&
        ea &&
        (!eb.fen || eb.fen === m.fenBefore) &&
        (!ea.fen || ea.fen === m.fenAfter)
      ) {
        const res = classifyEvaluatedMove({
          move: m,
          plyIndex: idx,
          sanHistory: sanList,
          evalBefore: { scoreType: eb.scoreType, scoreWhite: eb.scoreWhite },
          evalAfter: { scoreType: ea.scoreType, scoreWhite: ea.scoreWhite },
          bestMoveUci: eb.bestMoveUci,
          bestMoveSan: eb.bestMoveSan,
          secondBestScoreType: eb.secondBestScoreType,
          secondBestScoreWhite: eb.secondBestScoreWhite,
          pvSan: eb.pvSan,
          searchDepth: Math.min(eb.depth, ea.depth),
        });
        return { cls: res.classification, symbol: CLASSIFICATION_META[res.classification].symbol };
      }
    }
    const book = isMoveInBookOnly(sanList, idx, m.fenAfter);
    if (book.isBook) {
      return { cls: 'book', symbol: 'B' };
    }
    return null;
  };

  const rows: {
    moveNumber: number;
    white?: { record: MoveRecord; badge: { cls: MoveClassification; symbol: string } | null };
    black?: { record: MoveRecord; badge: { cls: MoveClassification; symbol: string } | null };
  }[] = [];

  for (let i = 0; i < moves.length; i += 2) {
    const wm = moves[i];
    const bm = moves[i + 1];
    rows.push({
      moveNumber: Math.floor(i / 2) + 1,
      white: wm ? { record: wm, badge: getBadgeForMove(wm, i) } : undefined,
      black: bm ? { record: bm, badge: getBadgeForMove(bm, i + 1) } : undefined,
    });
  }

  return (
    <div className="flex flex-col gap-3">
      {/* Transport Navigation */}
      <div className="grid grid-cols-4 gap-1.5">
        <button
          type="button"
          onClick={() => onGoToPly(0)}
          disabled={currentPly === 0}
          className="flex items-center justify-center py-2.5 rounded-md bg-[#1C1A16] border border-white/8 hover:bg-[#2A2620] disabled:opacity-35 disabled:pointer-events-none text-[#F2EDE4] transition-colors cursor-pointer"
          title="First position"
        >
          <ChevronFirst className="w-4 h-4" />
        </button>
        <button
          type="button"
          onClick={() => onGoToPly(Math.max(0, currentPly - 1))}
          disabled={currentPly === 0}
          className="flex items-center justify-center py-2.5 rounded-md bg-[#1C1A16] border border-white/8 hover:bg-[#2A2620] disabled:opacity-35 disabled:pointer-events-none text-[#F2EDE4] transition-colors cursor-pointer"
          title="Previous move (Left Arrow)"
        >
          <ChevronLeft className="w-4 h-4" />
        </button>
        <button
          type="button"
          onClick={() => onGoToPly(Math.min(moves.length, currentPly + 1))}
          disabled={currentPly >= moves.length}
          className="flex items-center justify-center py-2.5 rounded-md bg-[#1C1A16] border border-white/8 hover:bg-[#2A2620] disabled:opacity-35 disabled:pointer-events-none text-[#F2EDE4] transition-colors cursor-pointer"
          title="Next move (Right Arrow)"
        >
          <ChevronRight className="w-4 h-4" />
        </button>
        <button
          type="button"
          onClick={() => onGoToPly(moves.length)}
          disabled={currentPly >= moves.length}
          className="flex items-center justify-center py-2.5 rounded-md bg-[#1C1A16] border border-white/8 hover:bg-[#2A2620] disabled:opacity-35 disabled:pointer-events-none text-[#F2EDE4] transition-colors cursor-pointer"
          title="Latest move"
        >
          <ChevronLast className="w-4 h-4" />
        </button>
      </div>

      {/* Move Sheet */}
      <div className="rounded-lg bg-[#1C1A16] border border-white/8 overflow-hidden">
        <div className="px-3.5 py-2 border-b border-white/8 bg-[#221F1A] flex items-center justify-between text-[11px] text-[#A89F91]">
          <span>Move Sheet &amp; Classifications</span>
          <span className="font-mono-tabular">
            Ply {currentPly}/{moves.length}
          </span>
        </div>

        <div className="max-h-[340px] overflow-y-auto divide-y divide-white/[0.04]">
          {rows.length === 0 ? (
            <div className="p-4 text-center text-xs text-[#8E8577]">
              Play moves or select an opening line to record notation.
            </div>
          ) : (
            rows.map((row) => (
              <div
                key={row.moveNumber}
                className="grid grid-cols-[44px_1fr_1fr] items-center text-xs font-mono-tabular"
              >
                <span className="px-3 py-1.5 text-[#787063] bg-[#171512]">
                  {row.moveNumber}.
                </span>
                {row.white ? (
                  <button
                    type="button"
                    onClick={() => onGoToPly(row.white!.record.ply)}
                    className={`px-3 py-1.5 text-left flex items-center justify-between gap-1.5 transition-colors cursor-pointer ${
                      currentPly === row.white.record.ply
                        ? 'bg-[#D4A84F] text-[#161512] font-semibold'
                        : 'text-[#EFE7D6] hover:bg-white/5'
                    }`}
                  >
                    <span>{row.white.record.san}</span>
                    {row.white.badge && (
                      <span
                        className="w-[18px] h-[18px] rounded-full inline-flex items-center justify-center shrink-0 shadow-sm border border-[#12100C] ring-1 ring-white/30 ring-inset"
                        style={{
                          background: `radial-gradient(circle at 30% 25%, #FFFFFF58 0%, ${CLASSIFICATION_META[row.white.badge.cls].color} 55%, ${CLASSIFICATION_META[row.white.badge.cls].color} 100%)`,
                        }}
                        title={`${CLASSIFICATION_META[row.white.badge.cls].label} (${row.white.badge.symbol})`}
                      >
                        <ClassificationIcon classification={row.white.badge.cls} size={12} inverted />
                      </span>
                    )}
                  </button>
                ) : (
                  <span />
                )}
                {row.black ? (
                  <button
                    type="button"
                    onClick={() => onGoToPly(row.black!.record.ply)}
                    className={`px-3 py-1.5 text-left flex items-center justify-between gap-1.5 transition-colors cursor-pointer ${
                      currentPly === row.black.record.ply
                        ? 'bg-[#D4A84F] text-[#161512] font-semibold'
                        : 'text-[#D6CEC0] hover:bg-white/5'
                    }`}
                  >
                    <span>{row.black.record.san}</span>
                    {row.black.badge && (
                      <span
                        className="w-[18px] h-[18px] rounded-full inline-flex items-center justify-center shrink-0 shadow-sm border border-[#12100C] ring-1 ring-white/30 ring-inset"
                        style={{
                          background: `radial-gradient(circle at 30% 25%, #FFFFFF58 0%, ${CLASSIFICATION_META[row.black.badge.cls].color} 55%, ${CLASSIFICATION_META[row.black.badge.cls].color} 100%)`,
                        }}
                        title={`${CLASSIFICATION_META[row.black.badge.cls].label} (${row.black.badge.symbol})`}
                      >
                        <ClassificationIcon classification={row.black.badge.cls} size={12} inverted />
                      </span>
                    )}
                  </button>
                ) : (
                  <span />
                )}
              </div>
            ))
          )}
        </div>
      </div>

      {/* Action Buttons */}
      <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5">
        <button
          type="button"
          onClick={onUndo}
          disabled={!canUndo}
          className="flex items-center justify-center gap-1.5 px-3 py-2 rounded-md bg-[#1C1A16] border border-white/8 hover:bg-[#2A2620] disabled:opacity-35 disabled:pointer-events-none text-xs text-[#F2EDE4] transition-colors cursor-pointer whitespace-nowrap"
        >
          <Undo2 className="w-3.5 h-3.5" />
          <span>Undo</span>
        </button>
        <button
          type="button"
          onClick={onRedo}
          disabled={!canRedo}
          className="flex items-center justify-center gap-1.5 px-3 py-2 rounded-md bg-[#1C1A16] border border-white/8 hover:bg-[#2A2620] disabled:opacity-35 disabled:pointer-events-none text-xs text-[#F2EDE4] transition-colors cursor-pointer whitespace-nowrap"
        >
          <Redo2 className="w-3.5 h-3.5" />
          <span>Redo</span>
        </button>
        <button
          type="button"
          onClick={onFlipBoard}
          className="flex items-center justify-center gap-1.5 px-3 py-2 rounded-md bg-[#1C1A16] border border-white/8 hover:bg-[#2A2620] text-xs text-[#F2EDE4] transition-colors cursor-pointer whitespace-nowrap"
        >
          <FlipVertical2 className="w-3.5 h-3.5" />
          <span>Flip</span>
        </button>
        <button
          type="button"
          onClick={onRestart}
          className="flex items-center justify-center gap-1.5 px-3 py-2 rounded-md bg-[#1C1A16] border border-white/8 hover:bg-[#2A2620] text-xs text-[#F2EDE4] transition-colors cursor-pointer whitespace-nowrap"
        >
          <RotateCcw className="w-3.5 h-3.5" />
          <span>Restart</span>
        </button>
        <button
          type="button"
          onClick={onClearBoard}
          className="col-span-2 flex items-center justify-center gap-1.5 px-3 py-2 rounded-md bg-[#1C1A16] border border-white/8 hover:bg-[#2A2620] text-xs text-[#E6DFD3] transition-colors cursor-pointer whitespace-nowrap"
        >
          <Eraser className="w-3.5 h-3.5" />
          <span>Clear / Edit Board</span>
        </button>
      </div>
    </div>
  );
};
