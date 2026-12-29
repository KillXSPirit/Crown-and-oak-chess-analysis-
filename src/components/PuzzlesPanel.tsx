import React, { useMemo, useState } from 'react';
import {
  CheckCircle2,
  Flame,
  HelpCircle,
  Lightbulb,
  Play,
  RotateCcw,
  Sparkles,
  Star,
  Target,
  TrendingDown,
  XCircle,
} from 'lucide-react';
import { PUZZLES_CATALOG, getDailyPuzzle } from '../data/puzzles';
import type { PuzzleItem, PuzzleProgress } from '../types/chess';

export interface ActivePuzzleSession {
  puzzle: PuzzleItem;
  stepIndex: number; // index into solutionUci expecting user move (0, 2, 4...)
  status: 'solving' | 'wrong' | 'solved';
  hintShown: boolean;
  attempts: number;
  startedAt?: number;
}

interface PuzzlesPanelProps {
  progress: PuzzleProgress;
  session: ActivePuzzleSession | null;
  onStartPuzzle: (puzzle: PuzzleItem) => void;
  onExitPuzzle: () => void;
  onShowHint: () => void;
  onRetryPuzzle: () => void;
  onToggleSavePuzzle: (puzzleId: string) => void;
  onRevealSolution: () => void;
}

type CategoryFilter = 'all' | PuzzleItem['category'] | 'saved';

const CATEGORIES: { id: CategoryFilter; label: string }[] = [
  { id: 'all', label: 'All' },
  { id: 'checkmate', label: 'Mate' },
  { id: 'tactic', label: 'Tactics' },
  { id: 'endgame', label: 'Endgame' },
  { id: 'opening', label: 'Opening' },
  { id: 'defense', label: 'Defense' },
  { id: 'saved', label: 'Saved' },
];

function getIdeaHint(puzzle: PuzzleItem): string {
  const t = puzzle.themes[0]?.toLowerCase() ?? '';
  if (t.includes('back_rank')) return 'Check the opponent king’s escape squares along the back rank.';
  if (t.includes('smothered')) return 'The king is boxed in by its own pieces—look for a forcing knight check.';
  if (t.includes('fork')) return 'Find a single move that attacks two valuable targets at once.';
  if (t.includes('pin')) return 'Look along open files and diagonals for a piece tied down to the king or queen.';
  if (t.includes('skewer')) return 'Check a high-value piece to force it aside and win the piece behind it.';
  if (t.includes('sacrifice') || t.includes('greek')) return 'Calculate forcing captures that shatter the king’s pawn shelter.';
  if (puzzle.category === 'checkmate') return 'Look for forcing checks that eliminate every remaining escape square.';
  if (puzzle.category === 'defense') return 'Find the sole resource that neutralizes the opponent’s biggest threat.';
  if (puzzle.category === 'endgame') return 'Focus on king activity, opposition, or pushing a passed pawn first.';
  return 'Look for a forcing move that attacks a vulnerable piece and improves your position.';
}

export const PuzzlesPanel: React.FC<PuzzlesPanelProps> = ({
  progress,
  session,
  onStartPuzzle,
  onExitPuzzle,
  onShowHint,
  onRetryPuzzle,
  onToggleSavePuzzle,
  onRevealSolution,
}) => {
  const [filter, setFilter] = useState<CategoryFilter>('all');
  const [difficulty, setDifficulty] = useState<'all' | 'easy' | 'club' | 'hard'>('all');

  const todayStr = useMemo(() => new Date().toISOString().slice(0, 10), []);
  const dailyPuzzle = useMemo(() => getDailyPuzzle(todayStr), [todayStr]);
  const dailySolved = progress.solvedIds.includes(dailyPuzzle.id);

  // Personalized weakness detection from real themeStats
  const weakness = useMemo(() => {
    const entries = Object.entries(progress.themeStats)
      .filter(([, s]) => s.attempts >= 2)
      .map(([theme, s]) => ({
        theme,
        rate: Math.round((s.solved / s.attempts) * 100),
        attempts: s.attempts,
      }))
      .sort((a, b) => a.rate - b.rate);
    return entries[0] && entries[0].rate < 75 ? entries[0] : null;
  }, [progress.themeStats]);

  const filtered = useMemo(() => {
    return PUZZLES_CATALOG.filter((p) => {
      if (filter === 'saved' && !progress.savedIds.includes(p.id)) return false;
      if (filter !== 'all' && filter !== 'saved' && p.category !== filter) return false;
      if (difficulty === 'easy' && p.rating >= 1050) return false;
      if (difficulty === 'club' && (p.rating < 1050 || p.rating >= 1400)) return false;
      if (difficulty === 'hard' && p.rating < 1400) return false;
      return true;
    });
  }, [filter, difficulty, progress.savedIds]);

  const handleNextUnsolved = () => {
    const currentId = session?.puzzle.id;
    const pool = filtered.length > 0 ? filtered : PUZZLES_CATALOG;
    const unsolved = pool.filter((p) => !progress.solvedIds.includes(p.id) && p.id !== currentId);
    if (unsolved.length > 0) {
      onStartPuzzle(unsolved[0]);
      return;
    }
    const idx = pool.findIndex((p) => p.id === currentId);
    onStartPuzzle(pool[(idx + 1) % pool.length]);
  };

  const handlePracticeWeakness = () => {
    if (!weakness) return;
    const match = PUZZLES_CATALOG.find(
      (p) => p.themes.includes(weakness.theme) && !progress.solvedIds.includes(p.id)
    ) ?? PUZZLES_CATALOG.find((p) => p.themes.includes(weakness.theme));
    if (match) onStartPuzzle(match);
  };

  const recentSolves = (progress.recentSolves ?? []).slice(0, 5);
  const sideColor = session?.puzzle.fen.split(' ')[1] === 'b' ? 'Black' : 'White';

  return (
    <div className="flex flex-col gap-3">
      {/* Rating & Streak Summary */}
      <div className="grid grid-cols-3 gap-2">
        <div className="rounded-lg bg-[#1C1A16] border border-[#D4A84F]/30 px-2.5 py-2 text-center">
          <div className="text-[10px] uppercase tracking-wider text-[#9E9689]">Rating</div>
          <div className="font-mono-tabular text-base font-bold text-[#F2C94C]">{progress.rating}</div>
        </div>
        <div className="rounded-lg bg-[#1C1A16] border border-white/8 px-2.5 py-2 text-center">
          <div className="text-[10px] uppercase tracking-wider text-[#9E9689] inline-flex items-center gap-1">
            <Flame className="w-3 h-3 text-amber-400" />
            <span>Streak</span>
          </div>
          <div className="font-mono-tabular text-base font-bold text-[#F2EDE4]">
            {progress.streak} <span className="text-[10px] text-[#8E8577]">/ {progress.bestStreak}</span>
          </div>
        </div>
        <div className="rounded-lg bg-[#1C1A16] border border-white/8 px-2.5 py-2 text-center">
          <div className="text-[10px] uppercase tracking-wider text-[#9E9689]">Solved</div>
          <div className="font-mono-tabular text-base font-bold text-emerald-400">
            {progress.solvedIds.length}
            <span className="text-[10px] text-[#8E8577]">/{PUZZLES_CATALOG.length}</span>
          </div>
        </div>
      </div>

      {/* Personalized Weakness Recommendation */}
      {weakness && (
        <div className="rounded-lg bg-[#231917] border border-amber-500/30 px-3 py-2 flex items-center justify-between gap-2">
          <div className="min-w-0">
            <div className="text-[10px] font-bold uppercase tracking-wider text-amber-400 inline-flex items-center gap-1">
              <TrendingDown className="w-3 h-3" />
              <span>Recommended Focus</span>
            </div>
            <div className="text-[11px] text-[#E6DFD3] capitalize truncate">
              {weakness.theme.replace(/_/g, ' ')} ({weakness.rate}% across {weakness.attempts} tries)
            </div>
          </div>
          <button
            type="button"
            onClick={handlePracticeWeakness}
            className="px-2.5 py-1 rounded bg-amber-500/20 hover:bg-amber-500/30 border border-amber-500/40 text-[10px] font-semibold text-amber-200 cursor-pointer shrink-0"
          >
            Train
          </button>
        </div>
      )}

      {/* Active Puzzle Card (Chessonomy-inspired layout) */}
      {session ? (
        <div className="rounded-xl bg-[#191713] border border-[#D4A84F]/45 p-3.5 space-y-2.5">
          {/* Your Turn Header */}
          <div className="flex items-start justify-between gap-2">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-8 h-8 rounded-lg bg-[#D4A84F]/15 border border-[#D4A84F]/40 flex items-center justify-center shrink-0">
                <Target className="w-4 h-4 text-[#E6BC64]" />
              </div>
              <div className="min-w-0">
                <div className="flex items-center gap-1.5 text-[11px] text-[#F2EDE4] font-semibold">
                  <span
                    className={`w-2 h-2 rounded-full ${
                      sideColor === 'White' ? 'bg-[#F5EFE0]' : 'bg-[#3A352E] border border-white/40'
                    }`}
                  />
                  <span>Your Turn · {sideColor} to move</span>
                </div>
                <div className="text-[10px] text-[#9E9689] font-mono-tabular truncate">
                  {session.puzzle.title} · {session.puzzle.rating} Elo
                </div>
              </div>
            </div>
            <button
              type="button"
              onClick={() => onToggleSavePuzzle(session.puzzle.id)}
              className={`p-1.5 rounded-md border cursor-pointer shrink-0 ${
                progress.savedIds.includes(session.puzzle.id)
                  ? 'bg-[#D4A84F]/20 border-[#D4A84F] text-[#F2C94C]'
                  : 'bg-[#141310] border-white/10 text-[#9E9689] hover:text-[#F2EDE4]'
              }`}
              title="Bookmark puzzle"
              aria-label="Bookmark puzzle"
            >
              <Star
                className="w-3.5 h-3.5"
                fill={progress.savedIds.includes(session.puzzle.id) ? 'currentColor' : 'none'}
              />
            </button>
          </div>

          {/* What's the idea? Strategic hint card */}
          {session.status !== 'solved' && (
            <div className="rounded-lg bg-[#14120F] border border-white/8 px-3 py-2 space-y-1">
              <div className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-[#D4A84F]">
                <Lightbulb className="w-3.5 h-3.5" />
                <span>What&apos;s the idea?</span>
              </div>
              <p className="text-[11px] text-[#C8BFAF] leading-snug">
                {getIdeaHint(session.puzzle)}
              </p>
              {session.hintShown && (
                <div className="pt-1 text-[11px] text-[#F2C94C] font-medium">
                  Square hint:{' '}
                  <span className="font-mono-tabular uppercase font-bold">
                    {session.puzzle.solutionUci[session.stepIndex]?.slice(0, 2)}
                  </span>
                </div>
              )}
            </div>
          )}

          {/* Status Banner */}
          <div
            className={`rounded-md px-3 py-2 text-xs font-medium flex items-center gap-2 ${
              session.status === 'solved'
                ? 'bg-emerald-950/60 border border-emerald-500/40 text-emerald-200'
                : session.status === 'wrong'
                  ? 'bg-red-950/60 border border-red-500/40 text-red-200'
                  : 'bg-[#141310] border border-white/8 text-[#DFD7C8]'
            }`}
          >
            {session.status === 'solved' && <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />}
            {session.status === 'wrong' && <XCircle className="w-4 h-4 text-red-400 shrink-0" />}
            <span>
              {session.status === 'solved'
                ? 'Puzzle solved! Well calculated.'
                : session.status === 'wrong'
                  ? 'Not the best move — try again or use a hint.'
                  : 'Play the strongest move on the board.'}
            </span>
          </div>

          {session.status === 'solved' && (
            <p className="text-[11px] text-[#C8BFAF] leading-relaxed">{session.puzzle.explanation}</p>
          )}

          {/* Action Buttons */}
          <div className="flex flex-wrap items-center gap-1.5 pt-1">
            {session.status !== 'solved' && (
              <>
                <button
                  type="button"
                  onClick={onShowHint}
                  className="flex-1 py-2 px-2.5 rounded-lg bg-[#26231D] hover:bg-[#322E26] border border-white/10 text-xs text-[#E6DFD3] inline-flex items-center justify-center gap-1 cursor-pointer"
                >
                  <HelpCircle className="w-3.5 h-3.5" />
                  <span>Hint</span>
                </button>
                <button
                  type="button"
                  onClick={onRevealSolution}
                  className="flex-1 py-2 px-2.5 rounded-lg bg-[#D4A84F] hover:bg-[#E2BA64] text-[#141310] text-xs font-semibold cursor-pointer"
                >
                  Reveal Best Move
                </button>
              </>
            )}
            <button
              type="button"
              onClick={onRetryPuzzle}
              className="py-2 px-2.5 rounded-lg bg-[#26231D] hover:bg-[#322E26] border border-white/10 text-xs text-[#E6DFD3] inline-flex items-center gap-1 cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Retry</span>
            </button>
            <button
              type="button"
              onClick={handleNextUnsolved}
              className="flex-1 py-2 px-3 rounded-lg bg-[#D4A84F] hover:bg-[#E2BA64] text-[#141310] text-xs font-semibold cursor-pointer"
            >
              Next Puzzle
            </button>
            <button
              type="button"
              onClick={onExitPuzzle}
              className="py-2 px-2.5 rounded-lg bg-[#141310] hover:bg-white/10 border border-white/8 text-[11px] text-[#9E9689] cursor-pointer"
            >
              Exit
            </button>
          </div>
        </div>
      ) : (
        /* Daily Challenge Card */
        <div className="rounded-xl bg-gradient-to-br from-[#2B2418] to-[#1A1712] border border-[#D4A84F]/45 p-3">
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <div className="inline-flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider text-[#F2C94C] mb-0.5">
                <Sparkles className="w-3 h-3" />
                <span>Daily Challenge · {todayStr}</span>
              </div>
              <div className="text-xs font-semibold text-[#F7F3EB] truncate">{dailyPuzzle.title}</div>
              <div className="text-[11px] text-[#A89F91] font-mono-tabular">
                {dailyPuzzle.rating} Elo · {dailyPuzzle.category}
              </div>
            </div>
            <button
              type="button"
              onClick={() => onStartPuzzle(dailyPuzzle)}
              className="px-3 py-1.5 rounded-md bg-[#D4A84F] hover:bg-[#E2BA64] text-[#141310] text-xs font-semibold inline-flex items-center gap-1 shrink-0 cursor-pointer"
            >
              {dailySolved ? <CheckCircle2 className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5 fill-current" />}
              <span>{dailySolved ? 'Replay' : 'Solve'}</span>
            </button>
          </div>
        </div>
      )}

      {/* Last 5 Solves Ledger (Chessonomy-inspired) */}
      {recentSolves.length > 0 && (
        <div className="rounded-xl bg-[#14120F] border border-white/10 p-3 space-y-1.5">
          <div className="text-[11px] font-semibold text-[#E6DFD3]">Last {recentSolves.length} Solves</div>
          <div className="space-y-1">
            {recentSolves.map((entry, idx) => (
              <div
                key={`${entry.puzzleId}-${entry.timestamp}-${idx}`}
                className="flex items-center justify-between text-[11px] px-2 py-1 rounded bg-[#1B1915]"
              >
                <div className="flex items-center gap-2 min-w-0">
                  {entry.solved ? (
                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                  ) : (
                    <XCircle className="w-3.5 h-3.5 text-red-400 shrink-0" />
                  )}
                  <span className="font-mono-tabular font-semibold text-[#F2EDE4] truncate">
                    {entry.san || entry.title}
                  </span>
                </div>
                <div className="flex items-center gap-2.5 font-mono-tabular text-[10px] shrink-0">
                  <span className={entry.ratingDelta >= 0 ? 'text-emerald-400' : 'text-red-400'}>
                    {entry.ratingDelta >= 0 ? '+' : ''}
                    {entry.ratingDelta}
                  </span>
                  <span className="text-[#8E8577]">{entry.elapsedSec}s</span>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Filters */}
      <div className="space-y-2">
        <div className="flex items-center gap-1 p-0.5 rounded-md bg-[#141310] border border-white/8 overflow-x-auto no-scrollbar">
          {CATEGORIES.map((c) => (
            <button
              key={c.id}
              type="button"
              onClick={() => setFilter(c.id)}
              className={`px-2 py-1 rounded text-[11px] font-medium whitespace-nowrap shrink-0 cursor-pointer ${
                filter === c.id ? 'bg-[#2D2922] text-[#D4A84F]' : 'text-[#968E80] hover:text-[#F2EDE4]'
              }`}
            >
              {c.label}
            </button>
          ))}
        </div>

        <div className="grid grid-cols-4 gap-1">
          {(
            [
              ['all', 'All Elo'],
              ['easy', '< 1050'],
              ['club', '1050–1400'],
              ['hard', '1400+'],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => setDifficulty(id)}
              className={`py-1 rounded text-[10px] font-medium border cursor-pointer ${
                difficulty === id
                  ? 'bg-[#D4A84F]/20 border-[#D4A84F]/70 text-[#F2C94C]'
                  : 'bg-[#141310] border-white/8 text-[#9E9689] hover:text-[#F2EDE4]'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {/* Puzzle List */}
      <div className="max-h-[260px] overflow-y-auto flex flex-col gap-1.5 pr-0.5">
        {filtered.length === 0 ? (
          <div className="rounded-lg bg-[#1C1A16] border border-white/8 p-4 text-center text-xs text-[#A89F91]">
            No puzzles match this filter.
          </div>
        ) : (
          filtered.map((p) => {
            const solved = progress.solvedIds.includes(p.id);
            const active = session?.puzzle.id === p.id;
            return (
              <button
                key={p.id}
                type="button"
                onClick={() => onStartPuzzle(p)}
                className={`w-full text-left px-3 py-2 rounded-lg border flex items-center justify-between gap-2 transition-colors cursor-pointer ${
                  active
                    ? 'bg-[#2A241A] border-[#D4A84F]'
                    : 'bg-[#1C1A16] border-white/8 hover:border-white/20'
                }`}
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5">
                    {solved ? (
                      <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                    ) : (
                      <span className="w-3.5 h-3.5 rounded-full border border-white/20 shrink-0" />
                    )}
                    <span className="text-xs font-semibold text-[#F2EDE4] truncate">{p.title}</span>
                  </div>
                  <div className="text-[10px] text-[#9E9689] pl-5 capitalize">
                    {p.category} · {p.themes.slice(0, 2).join(', ').replace(/_/g, ' ')}
                  </div>
                </div>
                <span className="font-mono-tabular text-[11px] font-semibold text-[#D4A84F] shrink-0">
                  {p.rating}
                </span>
              </button>
            );
          })
        )}
      </div>
    </div>
  );
};
