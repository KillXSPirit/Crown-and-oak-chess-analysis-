import React from 'react';
import { Award, Download, Loader2, Play, Square, Flame, AlertTriangle } from 'lucide-react';
import {
  ALL_CLASSIFICATIONS,
  CLASSIFICATION_META,
  exportReviewReportText,
  type GameReviewReport,
} from '../utils/gameReview';
import { formatEvalScore } from '../utils/chessHelpers';
import { ClassificationBadge, ClassificationIcon } from './ClassificationBadge';
import { MoveClassificationPanel } from './MoveClassificationPanel';

interface GameReviewPanelProps {
  report: GameReviewReport | null;
  isReviewing: boolean;
  progress: { current: number; total: number } | null;
  reviewDepth: number;
  onChangeReviewDepth: (depth: number) => void;
  hasMoves: boolean;
  selectedPly: number;
  openingName?: string;
  onRunReview: () => void;
  onCancelReview: () => void;
  onJumpToPly: (ply: number) => void;
  onPlayBest?: (uci: string) => void;
  onAskCoach?: (question: string) => void;
  onTrainWeakness?: () => void;
}

function estimateRatingFromAccuracy(accuracy: number): number {
  const clamped = Math.max(0, Math.min(100, accuracy));
  return Math.round(450 + Math.pow(clamped / 100, 1.85) * 2350);
}

export const GameReviewPanel: React.FC<GameReviewPanelProps> = ({
  report,
  isReviewing,
  progress,
  reviewDepth,
  onChangeReviewDepth,
  hasMoves,
  selectedPly,
  openingName,
  onRunReview,
  onCancelReview,
  onJumpToPly,
  onPlayBest,
  onAskCoach,
  onTrainWeakness,
}) => {
  const selectedReviewedMove = report?.reviewedMoves.find((m) => m.ply === selectedPly) ?? null;

  const handleExport = () => {
    if (!report) return;
    const text = exportReviewReportText(report, openingName);
    const blob = new Blob([text], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `crown-oak-review-${new Date().toISOString().slice(0, 10)}.txt`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-[#D4A84F]">
          <Award size={18} />
          <h3 className="font-display font-semibold text-base text-[#F2EDE4]">Game Review</h3>
        </div>
        <div className="flex items-center gap-2">
          <select
            value={reviewDepth}
            onChange={(e) => onChangeReviewDepth(Number(e.target.value))}
            disabled={isReviewing}
            className="rounded-lg border border-white/10 bg-[#1B1916] px-2 py-1.5 text-[11px] font-mono-tabular text-[#E3DACB]"
            aria-label="Review Stockfish depth"
          >
            <option value={8}>Depth 8 (Fast)</option>
            <option value={10}>Depth 10 (Balanced)</option>
            <option value={12}>Depth 12 (Deep)</option>
            <option value={14}>Depth 14 (Pro)</option>
            <option value={18}>Depth 18 (Master)</option>
            <option value={20}>Depth 20 (Very Deep)</option>
            <option value={25}>Depth 25 (Slow)</option>
            <option value={30}>Depth 30 (Max)</option>
          </select>
          {isReviewing ? (
            <button
              type="button"
              onClick={onCancelReview}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-red-500/20 hover:bg-red-500/30 border border-red-500/40 text-red-200 text-xs font-medium cursor-pointer"
            >
              <Square size={12} /> Stop
            </button>
          ) : (
            <button
              type="button"
              disabled={!hasMoves}
              onClick={onRunReview}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#D4A84F] hover:bg-[#E0B760] disabled:opacity-40 text-[#15120D] text-xs font-semibold cursor-pointer"
            >
              <Play size={12} /> {report ? 'Re-run' : 'Run Review'}
            </button>
          )}
        </div>
      </div>

      {/* Live Stockfish Progress Bar */}
      {isReviewing && progress && (
        <div className="rounded-xl border border-[#D4A84F]/30 bg-[#1B1916] p-3 space-y-2">
          <div className="flex items-center justify-between text-xs">
            <span className="inline-flex items-center gap-1.5 text-[#E8C574]">
              <Loader2 size={13} className="animate-spin" />
              Analyzing with Stockfish 19 NNUE (depth {reviewDepth})…
            </span>
            <span className="font-mono-tabular text-[#F2EDE4]">
              {progress.current} / {progress.total}
            </span>
          </div>
          <div className="h-2 w-full rounded-full bg-black/40 overflow-hidden">
            <div
              className="h-full bg-[#D4A84F] transition-all duration-200"
              style={{ width: `${Math.round((progress.current / Math.max(1, progress.total)) * 100)}%` }}
            />
          </div>
        </div>
      )}

      {!report && !isReviewing && (
        <div className="rounded-xl border border-white/10 bg-[#1B1916] p-4 text-xs text-[#A89F91] leading-relaxed">
          {hasMoves
            ? 'Click “Run Review” to evaluate every position with genuine Stockfish 19 NNUE (MultiPV 2), classify all moves, detect sacrifices, compute phase accuracy, and generate a coach’s summary.'
            : 'Play or load a game (PGN) first to run a full Stockfish Game Review.'}
        </div>
      )}

      {report && (
        <div className="space-y-3.5">
          {/* Mated.GG-style Accuracy + Estimated Rating Cards */}
          <div className="rounded-xl bg-[#191713] border border-[#D4A84F]/25 p-3 space-y-2.5">
            <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-2">
              <div className="text-center">
                <div className="text-[10px] uppercase tracking-wider text-[#9E9689]">White</div>
                <div className="font-mono-tabular text-2xl font-bold text-[#F5EFE0]">
                  {report.whiteAccuracy.toFixed(1)}%
                </div>
                <div className="font-mono-tabular text-[10px] text-[#D4A84F]">
                  Est. {estimateRatingFromAccuracy(report.whiteAccuracy)}
                </div>
              </div>
              <div className="text-[9px] uppercase tracking-widest text-[#787063] font-semibold">
                VS
              </div>
              <div className="text-center">
                <div className="text-[10px] uppercase tracking-wider text-[#9E9689]">Black</div>
                <div className="font-mono-tabular text-2xl font-bold text-[#F2EDE4]">
                  {report.blackAccuracy.toFixed(1)}%
                </div>
                <div className="font-mono-tabular text-[10px] text-[#D4A84F]">
                  Est. {estimateRatingFromAccuracy(report.blackAccuracy)}
                </div>
              </div>
            </div>

            {/* Horizontal comparative accuracy meter */}
            <div className="h-1.5 rounded-full bg-[#12110E] overflow-hidden flex">
              <div
                className="h-full bg-[#4ADE80]"
                style={{
                  width: `${Math.round(
                    (report.whiteAccuracy / Math.max(1, report.whiteAccuracy + report.blackAccuracy)) * 100
                  )}%`,
                }}
              />
              <div className="h-full flex-1 bg-[#D4A84F]" />
            </div>

            <div className="grid grid-cols-2 gap-2 text-[10px] font-mono-tabular text-[#9A9284] pt-0.5">
              <div className="text-center">
                Op {report.whitePhaseAccuracy.opening ?? '—'} · Mid {report.whitePhaseAccuracy.middlegame ?? '—'} · End {report.whitePhaseAccuracy.endgame ?? '—'}
              </div>
              <div className="text-center">
                Op {report.blackPhaseAccuracy.opening ?? '—'} · Mid {report.blackPhaseAccuracy.middlegame ?? '—'} · End {report.blackPhaseAccuracy.endgame ?? '—'}
              </div>
            </div>
          </div>

          {/* Coach's Review Narrative Box (grounded in real report stats) */}
          <div className="rounded-xl bg-[#1C1812] border border-[#D4A84F]/30 p-3 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-bold uppercase tracking-wider text-[#E6BC64]">
                Coach&apos;s Review
              </span>
              {openingName && (
                <span className="text-[10px] text-[#A89F91] truncate max-w-[180px]">{openingName}</span>
              )}
            </div>
            <p className="text-xs text-[#E2DACB] leading-relaxed">
              {report.summaryText}
              {report.biggestSwing
                ? ` The game pivoted at ${Math.ceil(report.biggestSwing.ply / 2)}.${report.biggestSwing.color === 'b' ? '..' : ''} ${report.biggestSwing.san} (${formatEvalScore(report.biggestSwing.scoreTypeBefore, report.biggestSwing.evalBefore)} → ${formatEvalScore(report.biggestSwing.scoreTypeAfter, report.biggestSwing.evalAfter)}).`
                : ''}
            </p>
            {(report.tacticalMistakes > 0 || report.positionalMistakes > 0) && onTrainWeakness && (
              <button
                type="button"
                onClick={onTrainWeakness}
                className="px-2.5 py-1 rounded-md bg-[#D4A84F]/15 hover:bg-[#D4A84F]/25 border border-[#D4A84F]/45 text-[11px] font-semibold text-[#F2C94C] cursor-pointer"
              >
                Practice {report.tacticalMistakes >= report.positionalMistakes ? 'Tactical Puzzles' : 'Positional Themes'} →
              </button>
            )}
          </div>

          {/* Sacrifices & Error Profile */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-[11px]">
            <div className="rounded-lg bg-black/25 border border-white/5 px-2.5 py-2">
              <div className="text-[#8E8679] flex items-center gap-1"><Flame size={11} className="text-[#22C58B]" /> Sound Sacs</div>
              <div className="font-mono-tabular font-semibold text-sm text-[#22C58B]">{report.soundSacrifices}</div>
            </div>
            <div className="rounded-lg bg-black/25 border border-white/5 px-2.5 py-2">
              <div className="text-[#8E8679]">Unsound Sacs</div>
              <div className="font-mono-tabular font-semibold text-sm text-[#EF4444]">{report.unsoundSacrifices}</div>
            </div>
            <div className="rounded-lg bg-black/25 border border-white/5 px-2.5 py-2">
              <div className="text-[#8E8679] flex items-center gap-1"><AlertTriangle size={11} className="text-[#F97316]" /> Tactical Err.</div>
              <div className="font-mono-tabular font-semibold text-sm text-[#F97316]">{report.tacticalMistakes}</div>
            </div>
            <div className="rounded-lg bg-black/25 border border-white/5 px-2.5 py-2">
              <div className="text-[#8E8679]">Positional Err.</div>
              <div className="font-mono-tabular font-semibold text-sm text-[#EAB308]">{report.positionalMistakes}</div>
            </div>
          </div>

          {/* All 20 Move Classifications Breakdown Table */}
          <div className="rounded-xl border border-white/10 bg-[#191714] overflow-hidden">
            <div className="grid grid-cols-[1fr_48px_48px] px-3 py-2 text-[10px] uppercase tracking-wider text-[#8E8679] border-b border-white/5">
              <span>Classification</span>
              <span className="text-center">W</span>
              <span className="text-center">B</span>
            </div>
            <div className="divide-y divide-white/5 max-h-60 overflow-y-auto">
              {ALL_CLASSIFICATIONS.map((cls) => {
                const wCount = report.whiteStats[cls] ?? 0;
                const bCount = report.blackStats[cls] ?? 0;
                const meta = CLASSIFICATION_META[cls];
                if (wCount === 0 && bCount === 0 && !['brilliant', 'great', 'best', 'inaccuracy', 'mistake', 'blunder'].includes(cls)) {
                  return null;
                }
                return (
                  <div key={cls} className="grid grid-cols-[1fr_48px_48px] items-center px-3 py-1.5 text-xs">
                    <span className="flex items-center gap-2 text-[#DFD7C8]">
                      <ClassificationIcon classification={cls} size={13} />
                      <span>{meta.label}</span>
                      <span className="font-mono-tabular text-[10px] opacity-60">{meta.symbol}</span>
                    </span>
                    <span className="text-center font-mono-tabular text-[#F2EDE4]">{wCount}</span>
                    <span className="text-center font-mono-tabular text-[#F2EDE4]">{bCount}</span>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Selected Move Deep Dive */}
          {selectedReviewedMove && (
            <MoveClassificationPanel
              move={selectedReviewedMove}
              onPlayBest={onPlayBest}
              onAskCoach={onAskCoach}
            />
          )}

          {/* Critical Turning Points */}
          {report.criticalMoments.length > 0 && (
            <div className="space-y-2">
              <div className="text-[11px] uppercase tracking-wider text-[#A89F91]">Critical Moments</div>
              <div className="space-y-1.5 max-h-48 overflow-y-auto pr-1">
                {report.criticalMoments.map((cm) => (
                  <button
                    key={cm.ply}
                    type="button"
                    onClick={() => onJumpToPly(cm.ply)}
                    className={`w-full text-left rounded-lg border px-2.5 py-2 transition-colors cursor-pointer ${
                      selectedPly === cm.ply
                        ? 'border-[#D4A84F]/60 bg-[#D4A84F]/10'
                        : 'border-white/5 bg-[#191714] hover:border-white/20'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span className="font-mono-tabular text-xs font-semibold text-[#F2EDE4]">
                          {cm.moveNumber}.{cm.color === 'b' ? '..' : ''} {cm.san}
                        </span>
                        <ClassificationBadge classification={cm.classification} compact />
                      </div>
                      <span className="font-mono-tabular text-[10px] text-[#A89F91]">
                        {cm.evalBeforeLabel} → {cm.evalAfterLabel}
                      </span>
                    </div>
                    <p className="mt-1 text-[11px] text-[#A89F91] line-clamp-1">{cm.reason}</p>
                  </button>
                ))}
              </div>
            </div>
          )}

          <div className="flex items-center justify-between gap-2 pt-1">
            <p className="text-[11px] text-[#8E8679]">
              Win% accuracy formula · Depth {report.depthUsed}
            </p>
            <button
              type="button"
              onClick={handleExport}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-white/10 bg-[#221F1B] hover:border-[#D4A84F]/40 text-[11px] text-[#DFD7C8] cursor-pointer"
            >
              <Download size={12} /> Export Report
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
