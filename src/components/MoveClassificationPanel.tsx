import React from 'react';
import { Shield, Flame, Compass, BookOpen, AlertTriangle } from 'lucide-react';
import type { ReviewedMove } from '../utils/gameReview';
import { CLASSIFICATION_META } from '../utils/gameReview';
import { formatEvalScore } from '../utils/chessHelpers';
import { ClassificationBadge } from './ClassificationBadge';

interface MoveClassificationPanelProps {
  move: ReviewedMove | null;
  onPlayBest?: (uci: string) => void;
  onAskCoach?: (question: string) => void;
}

export const MoveClassificationPanel: React.FC<MoveClassificationPanelProps> = ({
  move,
  onPlayBest,
  onAskCoach,
}) => {
  if (!move) {
    return (
      <div className="rounded-lg border border-white/10 bg-[#1B1916] p-3.5 text-xs text-[#A89F91]">
        Play a move or run Stockfish Game Review to inspect move classifications, sacrifice compensation, and tactical explanations.
      </div>
    );
  }

  const meta = CLASSIFICATION_META[move.classification];
  const moveNum = Math.ceil(move.ply / 2);
  const evalBeforeStr = formatEvalScore(move.scoreTypeBefore, move.evalBefore);
  const evalAfterStr = formatEvalScore(move.scoreTypeAfter, move.evalAfter);
  const deltaWp = (move.winProbAfter - move.winProbBefore) * (move.color === 'w' ? 1 : -1);

  return (
    <div className="rounded-xl border border-white/10 bg-[#191714] p-3.5 space-y-3">
      {/* Header row */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className="font-mono-tabular text-sm font-semibold text-[#F2EDE4]">
            {moveNum}.{move.color === 'b' ? '..' : ''} {move.san}
          </span>
          <ClassificationBadge classification={move.classification} />
        </div>
        <div className="flex items-center gap-2 text-[11px] font-mono-tabular text-[#A89F91]">
          <span>{evalBeforeStr}</span>
          <span>→</span>
          <span className="text-[#F2EDE4]">{evalAfterStr}</span>
          <span className={deltaWp >= -1 ? 'text-[#22C58B]' : deltaWp >= -8 ? 'text-[#EAB308]' : 'text-[#EF4444]'}>
            ({deltaWp >= 0 ? '+' : ''}
            {deltaWp.toFixed(1)}%)
          </span>
        </div>
      </div>

      {/* Main explanation */}
      <p className="text-xs leading-relaxed text-[#D8D0C2]">{move.explanation}</p>

      {/* Engine verification & alternative */}
      <div className="grid grid-cols-2 gap-2 text-[11px]">
        <div className="rounded-lg bg-black/25 border border-white/5 px-2.5 py-2">
          <div className="text-[#8E8679] uppercase tracking-wider text-[10px]">Best Engine Move</div>
          <div className="mt-0.5 flex items-center justify-between gap-1">
            <span className="font-mono-tabular font-semibold text-[#E8B84B]">
              {move.bestMoveSan ?? (move.isBook ? 'Book line' : '—')}
            </span>
            {move.bestMoveUci && onPlayBest && move.bestMoveSan !== move.san && (
              <button
                type="button"
                onClick={() => onPlayBest(move.bestMoveUci!)}
                className="text-[10px] text-[#7FA6B8] hover:text-[#F2EDE4] underline cursor-pointer"
              >
                Try
              </button>
            )}
          </div>
        </div>
        <div className="rounded-lg bg-black/25 border border-white/5 px-2.5 py-2">
          <div className="text-[#8E8679] uppercase tracking-wider text-[10px]">Verification</div>
          <div className="mt-0.5 font-mono-tabular text-[#E3DACB]">
            {move.depthUsed ? `Depth ${move.depthUsed}` : 'Live'}
            {move.confidence ? ` · ${move.confidence} conf.` : ''}
          </div>
        </div>
      </div>

      {/* Flags strip: book / forced / phase / accuracy */}
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-[#A89F91]">
        <span className="inline-flex items-center gap-1 capitalize">
          <CompassIcon phase={move.phase} />
          {move.phase}
        </span>
        <span>Accuracy: <strong className="text-[#F2EDE4] font-mono-tabular">{move.accuracy.toFixed(0)}%</strong></span>
        {move.isBook && (
          <span className="inline-flex items-center gap-1 text-[#C7A264]">
            <BookOpen size={11} />
            {move.openingEco ?? 'Theory'}
          </span>
        )}
        {move.isForced && <span className="text-[#94A3B8]">Forced (1 legal move)</span>}
        {move.isErrorTactical && (
          <span className="inline-flex items-center gap-1 text-[#F97316]">
            <AlertTriangle size={11} /> Tactical error
          </span>
        )}
        {move.isErrorPositional && (
          <span className="inline-flex items-center gap-1 text-[#EAB308]">
            <Shield size={11} /> Positional error
          </span>
        )}
      </div>

      {/* Dedicated Sacrifice Verification Card */}
      {move.sacrifice.isSacrifice && (
        <div
          className="rounded-lg border p-2.5 space-y-1.5"
          style={{
            borderColor:
              move.sacrifice.verdict === 'unsound'
                ? 'rgba(239, 68, 68, 0.35)'
                : move.sacrifice.verdict === 'speculative'
                  ? 'rgba(56, 189, 248, 0.35)'
                  : 'rgba(34, 197, 139, 0.38)',
            backgroundColor:
              move.sacrifice.verdict === 'unsound'
                ? 'rgba(239, 68, 68, 0.08)'
                : move.sacrifice.verdict === 'speculative'
                  ? 'rgba(56, 189, 248, 0.08)'
                  : 'rgba(34, 197, 139, 0.08)',
          }}
        >
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#F2EDE4]">
              <Flame size={13} className="text-[#E8B84B]" />
              {move.sacrifice.title}
            </span>
            <span className="font-mono-tabular text-[11px] text-[#C8C0B2]">
              -{(move.sacrifice.materialLostCp / 100).toFixed(1)} mat
            </span>
          </div>
          {move.sacrifice.compensationFactors.length > 0 && (
            <ul className="space-y-0.5 text-[11px] text-[#D4CCC0]">
              {move.sacrifice.compensationFactors.map((f, i) => (
                <li key={i}>· {f}</li>
              ))}
            </ul>
          )}
        </div>
      )}

      {/* Tactical & Positional Notes */}
      {(move.tacticalNotes.length > 0 || move.positionalNotes.length > 0) && (
        <div className="space-y-1 text-[11px] text-[#B8B0A2] border-t border-white/5 pt-2">
          {move.tacticalNotes.length > 0 && (
            <p>
              <span className="text-[#E8B84B] font-medium">Tactics:</span> {move.tacticalNotes.join(' · ')}
            </p>
          )}
          {move.positionalNotes.length > 0 && (
            <p>
              <span className="text-[#7FA6B8] font-medium">Position:</span> {move.positionalNotes.join(' · ')}
            </p>
          )}
        </div>
      )}

      {/* PV preview */}
      {move.pvSan && move.pvSan.length > 0 && (
        <div className="text-[11px] font-mono-tabular text-[#A89F91] border-t border-white/5 pt-2 truncate" title={move.pvSan.join(' ')}>
          PV: <span className="text-[#D8D0C2]">{move.pvSan.slice(0, 8).join(' ')}</span>
        </div>
      )}

      {onAskCoach && (
        <button
          type="button"
          onClick={() =>
            onAskCoach(
              move.sacrifice.isSacrifice
                ? `Why is ${move.san} classified as ${meta.label} (${move.sacrifice.verdict} sacrifice)?`
                : `Explain why ${move.san} is classified as ${meta.label}${move.bestMoveSan && move.bestMoveSan !== move.san ? ` instead of ${move.bestMoveSan}` : ''}.`
            )
          }
          className="w-full py-2 rounded-lg border border-[#D4A84F]/35 bg-[#D4A84F]/10 hover:bg-[#D4A84F]/20 text-xs font-medium text-[#E8C574] transition-colors cursor-pointer"
        >
          Ask AI Coach About {move.san}
        </button>
      )}
    </div>
  );
};

const CompassIcon: React.FC<{ phase: 'opening' | 'middlegame' | 'endgame' }> = ({ phase }) => {
  if (phase === 'opening') return <BookOpen size={11} className="text-[#C7A264]" />;
  if (phase === 'endgame') return <Shield size={11} className="text-[#7FA6B8]" />;
  return <CompassSmall />;
};

const CompassSmall: React.FC = () => <Flame size={11} className="text-[#E8B84B]" />;
