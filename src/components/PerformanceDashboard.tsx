import React, { useMemo, useState } from 'react';
import {
  Award,
  BarChart3,
  Clock,
  Crown,
  Flame,
  Play,
  RefreshCw,
  Search,
  Star,
  Target,
  Trash2,
  TrendingUp,
  Trophy,
  User,
  Wrench,
} from 'lucide-react';
import type {
  PlayerProfile,
  PuzzleProgress,
  RatingCategory,
  SavedGame,
} from '../types/chess';
import { computePeriodRatingDelta, formatDuration } from '../utils/ratings';

interface PerformanceDashboardProps {
  profile: PlayerProfile;
  savedGames: SavedGame[];
  puzzleProgress: PuzzleProgress;
  onUpdateUsername: (username: string) => void;
  onReplayGame: (game: SavedGame) => void;
  onReviewGame: (game: SavedGame) => void;
  onToggleFavoriteGame: (id: string) => void;
  onDeleteSavedGame: (id: string) => void;
  onOpenSettings: () => void;
  onOpenLibrary: () => void;
  onTrainPuzzles: () => void;
  onPlayGame: () => void;
}

type DateRange = 'all' | '30d' | '7d';
type SortMode = 'newest' | 'accuracy' | 'moves';
type OutcomeFilter = 'all' | 'win' | 'draw' | 'loss' | 'favorites';

interface DonutSegment {
  label: string;
  value: number;
  color: string;
}

const DonutChart: React.FC<{
  segments: DonutSegment[];
  centerValue: string;
  centerLabel?: string;
  emptyText: string;
}> = React.memo(({ segments, centerValue, centerLabel, emptyText }) => {
  const total = segments.reduce((sum, s) => sum + s.value, 0);
  const r = 42;
  const cx = 56;
  const cy = 56;
  const circumference = 2 * Math.PI * r;

  if (total === 0) {
    return (
      <div className="flex flex-col items-center justify-center h-[140px] text-center px-3">
        <svg viewBox="0 0 112 112" className="w-24 h-24 opacity-40">
          <circle
            cx={cx}
            cy={cy}
            r={r}
            fill="none"
            stroke="rgba(255,255,255,0.12)"
            strokeWidth="12"
          />
        </svg>
        <p className="text-[11px] text-[#8E8577] mt-1">{emptyText}</p>
      </div>
    );
  }

  let offset = 0;
  return (
    <div className="flex items-center gap-3 sm:gap-4">
      <div className="relative w-[108px] h-[108px] shrink-0">
        <svg viewBox="0 0 112 112" className="w-full h-full -rotate-90">
          {segments
            .filter((s) => s.value > 0)
            .map((seg) => {
              const frac = seg.value / total;
              const dash = Math.max(0, frac * circumference - (segments.filter((x) => x.value > 0).length > 1 ? 2 : 0));
              const curOffset = offset;
              offset += frac * circumference;
              return (
                <circle
                  key={seg.label}
                  cx={cx}
                  cy={cy}
                  r={r}
                  fill="none"
                  stroke={seg.color}
                  strokeWidth="12"
                  strokeDasharray={`${dash} ${circumference}`}
                  strokeDashoffset={-curOffset}
                  strokeLinecap="butt"
                >
                  <title>
                    {seg.label}: {seg.value} ({Math.round(frac * 100)}%)
                  </title>
                </circle>
              );
            })}
        </svg>
        <div className="absolute inset-0 flex flex-col items-center justify-center text-center pointer-events-none">
          <span className="font-mono-tabular text-sm font-bold text-[#F5EFE4] leading-none">
            {centerValue}
          </span>
          {centerLabel && (
            <span className="text-[9px] text-[#9E9689] mt-0.5 uppercase tracking-wider">
              {centerLabel}
            </span>
          )}
        </div>
      </div>

      <div className="flex-1 min-w-0 space-y-1.5 text-[11px]">
        {segments.map((seg) => {
          const pct = total > 0 ? Math.round((seg.value / total) * 100) : 0;
          return (
            <div key={seg.label} className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 min-w-0">
                <span
                  className="w-2.5 h-2.5 rounded-full shrink-0"
                  style={{ backgroundColor: seg.color }}
                />
                <span className="text-[#D6CEC0] truncate">{seg.label}</span>
              </span>
              <span className="font-mono-tabular text-[#A89F91] shrink-0">
                {seg.value} <span className="text-[#787063]">({pct}%)</span>
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
});

function getPlayerOutcome(g: SavedGame): 'win' | 'loss' | 'draw' | 'other' {
  if (g.result === '1/2-1/2') return 'draw';
  if (g.result !== '1-0' && g.result !== '0-1') return 'other';
  if (g.playerSide === 'b') return g.result === '0-1' ? 'win' : 'loss';
  return g.result === '1-0' ? 'win' : 'loss';
}

function getPlayerAccuracy(g: SavedGame): number | null {
  if (g.playerSide === 'b' && typeof g.blackAccuracy === 'number') return g.blackAccuracy;
  if (g.playerSide === 'w' && typeof g.whiteAccuracy === 'number') return g.whiteAccuracy;
  if (typeof g.whiteAccuracy === 'number' && typeof g.blackAccuracy === 'number') {
    return (g.whiteAccuracy + g.blackAccuracy) / 2;
  }
  return typeof g.whiteAccuracy === 'number'
    ? g.whiteAccuracy
    : typeof g.blackAccuracy === 'number'
      ? g.blackAccuracy
      : null;
}

export const PerformanceDashboard: React.FC<PerformanceDashboardProps> = ({
  profile,
  savedGames,
  puzzleProgress,
  onUpdateUsername,
  onReplayGame,
  onReviewGame,
  onToggleFavoriteGame,
  onDeleteSavedGame,
  onOpenSettings,
  onOpenLibrary,
  onTrainPuzzles,
  onPlayGame,
}) => {
  const [dateRange, setDateRange] = useState<DateRange>('all');
  const [selectedCategory, setSelectedCategory] = useState<RatingCategory>('rapid');
  const [searchQuery, setSearchQuery] = useState('');
  const [sortMode, setSortMode] = useState<SortMode>('newest');
  const [outcomeFilter, setOutcomeFilter] = useState<OutcomeFilter>('all');
  const [editingName, setEditingName] = useState(false);
  const [nameDraft, setNameDraft] = useState(profile.username);
  const [hoverAccIdx, setHoverAccIdx] = useState<number | null>(null);
  const [hoverEloIdx, setHoverEloIdx] = useState<number | null>(null);
  const [refreshTick, setRefreshTick] = useState(0);

  const rangeGames = useMemo(() => {
    if (dateRange === 'all') return savedGames;
    const cutoff = Date.now() - (dateRange === '7d' ? 7 : 30) * 86_400_000;
    return savedGames.filter((g) => (g.createdAt || Date.parse(g.date) || 0) >= cutoff);
  }, [savedGames, dateRange, refreshTick]);

  const analytics = useMemo(() => {
    const totalGames = rangeGames.length;
    let wins = 0;
    let losses = 0;
    let draws = 0;
    let bestWinElo: number | null = null;
    let currentStreak = 0;
    let streakType: 'W' | 'L' | 'D' | null = null;
    let totalDurationSec = 0;
    let durationCount = 0;

    let whiteWins = 0;
    let whiteTotal = 0;
    let blackWins = 0;
    let blackTotal = 0;

    const endings = { checkmate: 0, timeout: 0, draw: 0, resignation: 0, other: 0 };
    const moveQuality = { best: 0, good: 0, inaccuracy: 0, mistake: 0, blunder: 0 };
    const phaseSums = { opening: 0, openingN: 0, middlegame: 0, middlegameN: 0, endgame: 0, endgameN: 0 };

    const openingMap = new Map<
      string,
      { name: string; eco?: string; games: number; wins: number; draws: number; losses: number }
    >();

    const sortedOldest = [...rangeGames].sort((a, b) => (a.createdAt || 0) - (b.createdAt || 0));
    const sortedNewest = [...sortedOldest].reverse();

    for (const g of sortedNewest) {
      const outcome = getPlayerOutcome(g);
      if (outcome !== 'other') {
        if (streakType === null) {
          streakType = outcome === 'win' ? 'W' : outcome === 'loss' ? 'L' : 'D';
          currentStreak = 1;
        } else if (
          (streakType === 'W' && outcome === 'win') ||
          (streakType === 'L' && outcome === 'loss') ||
          (streakType === 'D' && outcome === 'draw')
        ) {
          currentStreak += 1;
        } else {
          streakType = 'D';
          break;
        }
      }
    }

    for (const g of rangeGames) {
      const outcome = getPlayerOutcome(g);
      if (outcome === 'win') {
        wins += 1;
        if (typeof g.opponentElo === 'number') {
          bestWinElo = bestWinElo === null ? g.opponentElo : Math.max(bestWinElo, g.opponentElo);
        }
      } else if (outcome === 'loss') {
        losses += 1;
      } else if (outcome === 'draw') {
        draws += 1;
      }

      if (g.playerSide === 'b') {
        if (outcome !== 'other') {
          blackTotal += 1;
          if (outcome === 'win') blackWins += 1;
        }
      } else if (outcome !== 'other') {
        whiteTotal += 1;
        if (outcome === 'win') whiteWins += 1;
      }

      if (g.durationSec && g.durationSec > 0) {
        totalDurationSec += g.durationSec;
        durationCount += 1;
      }

      if (g.endReason === 'checkmate') endings.checkmate += 1;
      else if (g.endReason === 'timeout') endings.timeout += 1;
      else if (g.endReason === 'stalemate' || g.endReason === 'draw' || g.result === '1/2-1/2') endings.draw += 1;
      else if (g.endReason === 'resignation') endings.resignation += 1;
      else endings.other += 1;

      if (g.classificationCounts) {
        const c = g.classificationCounts;
        moveQuality.best += (c.brilliant ?? 0) + (c.great ?? 0) + (c.best ?? 0);
        moveQuality.good += (c.excellent ?? 0) + (c.good ?? 0) + (c.book ?? 0) + (c.forced ?? 0);
        moveQuality.inaccuracy += c.inaccuracy ?? 0;
        moveQuality.mistake += c.mistake ?? 0;
        moveQuality.blunder += (c.blunder ?? 0) + (c.missed_win ?? 0);
      }

      if (g.reviewAccuracyPhase) {
        if (typeof g.reviewAccuracyPhase.opening === 'number') {
          phaseSums.opening += g.reviewAccuracyPhase.opening;
          phaseSums.openingN += 1;
        }
        if (typeof g.reviewAccuracyPhase.middlegame === 'number') {
          phaseSums.middlegame += g.reviewAccuracyPhase.middlegame;
          phaseSums.middlegameN += 1;
        }
        if (typeof g.reviewAccuracyPhase.endgame === 'number') {
          phaseSums.endgame += g.reviewAccuracyPhase.endgame;
          phaseSums.endgameN += 1;
        }
      }

      const opKey = g.openingName || 'Unclassified';
      const entry = openingMap.get(opKey) ?? { name: opKey, eco: g.eco, games: 0, wins: 0, draws: 0, losses: 0 };
      entry.games += 1;
      if (outcome === 'win') entry.wins += 1;
      else if (outcome === 'draw') entry.draws += 1;
      else if (outcome === 'loss') entry.losses += 1;
      openingMap.set(opKey, entry);
    }

    const decided = wins + losses + draws;
    const winRate = decided > 0 ? (wins / decided) * 100 : null;
    const accPoints = sortedOldest
      .map((g) => ({
        date: g.date.slice(5),
        title: g.title,
        acc: getPlayerAccuracy(g),
      }))
      .filter((p): p is { date: string; title: string; acc: number } => p.acc !== null)
      .slice(-14);
    const avgAccuracy =
      accPoints.length > 0 ? accPoints.reduce((sum, p) => sum + p.acc, 0) / accPoints.length : null;
    const avgDurationSec = durationCount > 0 ? totalDurationSec / durationCount : undefined;

    const topOpenings = [...openingMap.values()]
      .sort((a, b) => b.games - a.games || b.wins - a.wins)
      .slice(0, 6);

    // Weakest puzzle theme (real data)
    const themeWeaknesses = Object.entries(puzzleProgress.themeStats)
      .filter(([, d]) => d.attempts >= 2)
      .map(([theme, d]) => ({ theme: theme.replace(/_/g, ' '), rate: Math.round((d.solved / d.attempts) * 100), attempts: d.attempts }))
      .sort((a, b) => a.rate - b.rate);

    // Real data-driven coaching insights (no fabricated stats)
    const insights: { title: string; body: string }[] = [];
    if (totalGames === 0) {
      insights.push({
        title: 'Start Tracking Your Progress',
        body: 'Complete a game against any bot personality or import a PGN to unlock accuracy trends, opening win rates, and personalized insights.',
      });
    } else {
      if (winRate !== null) {
        insights.push({
          title: winRate >= 60 ? 'Strong Winning Momentum' : 'Room to Convert More Games',
          body: `You hold a ${winRate.toFixed(1)}% win rate across ${decided} decided game${decided === 1 ? '' : 's'} (${wins}W · ${draws}D · ${losses}L). ${
            winRate >= 60
              ? 'Consider raising your bot Elo target by 100–200 points to keep challenging your calculation.'
              : 'Review your recent losses to spot the first turning point where the evaluation swung.'
          }`,
        });
      }
      if (avgAccuracy !== null) {
        insights.push({
          title: avgAccuracy >= 85 ? 'Sharpening Near Master Precision' : 'Tighten Critical Move Accuracy',
          body: `Your reviewed average accuracy is ${avgAccuracy.toFixed(1)}% across ${accPoints.length} analyzed game${accPoints.length === 1 ? '' : 's'}. Focus on cutting mistakes and blunders (${moveQuality.mistake} mistakes, ${moveQuality.blunder} blunders recorded).`,
        });
      } else {
        insights.push({
          title: 'Run Game Review for Move Quality',
          body: 'Click "Review" on any saved game below to compute real Stockfish accuracy, move classifications, and phase-by-phase grades.',
        });
      }
      if (themeWeaknesses.length > 0 && themeWeaknesses[0].rate < 75) {
        insights.push({
          title: `Focus Area: ${themeWeaknesses[0].theme}`,
          body: `Your puzzle accuracy on ${themeWeaknesses[0].theme} is ${themeWeaknesses[0].rate}% (${themeWeaknesses[0].attempts} attempts). Drilling a few targeted puzzles will quickly close this gap.`,
        });
      } else if (bestWinElo !== null) {
        insights.push({
          title: `Highest Victory: ${bestWinElo} Elo`,
          body: `Your best recorded win came against a ${bestWinElo}-rated opponent. Keep building opening depth and endgame technique to push higher.`,
        });
      }
    }

    return {
      totalGames,
      wins,
      losses,
      draws,
      winRate,
      avgAccuracy,
      bestWinElo,
      currentStreak: streakType && streakType !== 'D' ? `${currentStreak}${streakType}` : currentStreak > 0 ? `${currentStreak}D` : '—',
      avgDurationSec,
      whiteWinRate: whiteTotal > 0 ? Math.round((whiteWins / whiteTotal) * 100) : null,
      blackWinRate: blackTotal > 0 ? Math.round((blackWins / blackTotal) * 100) : null,
      whiteTotal,
      blackTotal,
      endings,
      moveQuality,
      phaseAvg: {
        opening: phaseSums.openingN > 0 ? Math.round(phaseSums.opening / phaseSums.openingN) : null,
        middlegame: phaseSums.middlegameN > 0 ? Math.round(phaseSums.middlegame / phaseSums.middlegameN) : null,
        endgame: phaseSums.endgameN > 0 ? Math.round(phaseSums.endgame / phaseSums.endgameN) : null,
      },
      accPoints,
      topOpenings,
      insights: insights.slice(0, 3),
    };
  }, [rangeGames, puzzleProgress.themeStats]);

  // Overall headline Elo (highest active category or Rapid default)
  const headlineBucket = useMemo(() => {
    const order: Array<Exclude<RatingCategory, 'puzzles'>> = ['rapid', 'blitz', 'bullet', 'classical'];
    const active = order.map((k) => ({ key: k, ...profile.ratings[k] })).filter((b) => b.games > 0);
    if (active.length === 0) return { key: 'rapid' as const, ...profile.ratings.rapid };
    return active.sort((a, b) => b.games - a.games)[0];
  }, [profile.ratings]);

  const peakOverall = Math.max(
    profile.ratings.bullet.peak,
    profile.ratings.blitz.peak,
    profile.ratings.rapid.peak,
    profile.ratings.classical.peak,
    puzzleProgress.rating
  );

  // Selected category Elo series
  const activeRatingSeries = useMemo(() => {
    if (selectedCategory === 'puzzles') {
      const pts = (puzzleProgress.recentSolves ?? []).slice().reverse();
      let running = puzzleProgress.rating;
      const derived = pts.map((s) => ({ rating: 0, delta: s.ratingDelta, label: s.san }));
      for (let i = derived.length - 1; i >= 0; i--) {
        derived[i].rating = running;
        running -= derived[i].delta;
      }
      return {
        current: puzzleProgress.rating,
        peak: Math.max(puzzleProgress.rating, ...derived.map((d) => d.rating)),
        dailyDelta: null,
        weeklyDelta: null,
        points: derived.map((d, i) => ({ x: i, y: d.rating, delta: d.delta, label: d.label })),
      };
    }
    const bucket = profile.ratings[selectedCategory];
    return {
      current: bucket.current,
      peak: bucket.peak,
      dailyDelta: computePeriodRatingDelta(bucket.history, 1),
      weeklyDelta: computePeriodRatingDelta(bucket.history, 7),
      points: bucket.history.slice(-24).map((p, i) => ({
        x: i,
        y: p.rating,
        delta: p.delta,
        label: new Date(p.timestamp).toLocaleDateString(undefined, { month: 'short', day: 'numeric' }),
      })),
    };
  }, [selectedCategory, profile.ratings, puzzleProgress]);

  const filteredHistory = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = rangeGames.filter((g) => {
      if (outcomeFilter === 'favorites' && !g.favorite) return false;
      if (outcomeFilter === 'win' && getPlayerOutcome(g) !== 'win') return false;
      if (outcomeFilter === 'loss' && getPlayerOutcome(g) !== 'loss') return false;
      if (outcomeFilter === 'draw' && getPlayerOutcome(g) !== 'draw') return false;
      if (!q) return true;
      return (
        g.title.toLowerCase().includes(q) ||
        g.white.toLowerCase().includes(q) ||
        g.black.toLowerCase().includes(q) ||
        (g.openingName ?? '').toLowerCase().includes(q) ||
        (g.eco ?? '').toLowerCase().includes(q)
      );
    });
    return list.sort((a, b) => {
      if (sortMode === 'accuracy') return (getPlayerAccuracy(b) ?? -1) - (getPlayerAccuracy(a) ?? -1);
      if (sortMode === 'moves') return b.movesCount - a.movesCount;
      return (b.createdAt || 0) - (a.createdAt || 0);
    });
  }, [rangeGames, searchQuery, outcomeFilter, sortMode]);

  // SVG accuracy trend geometry
  const accChart = useMemo(() => {
    const pts = analytics.accPoints;
    if (pts.length === 0) return null;
    const W = 320;
    const H = 132;
    const px = 26;
    const py = 14;
    const gw = W - px - 10;
    const gh = H - py - 20;
    const xAt = (i: number) => (pts.length === 1 ? px + gw / 2 : px + (i / (pts.length - 1)) * gw);
    const yAt = (v: number) => py + ((100 - Math.max(0, Math.min(100, v))) / 100) * gh;
    const line = pts.map((p, i) => `${i === 0 ? 'M' : 'L'}${xAt(i).toFixed(1)},${yAt(p.acc).toFixed(1)}`).join(' ');
    const area =
      pts.length >= 2
        ? `${line} L${xAt(pts.length - 1).toFixed(1)},${(py + gh).toFixed(1)} L${xAt(0).toFixed(1)},${(py + gh).toFixed(1)} Z`
        : '';
    return { W, H, px, py, gw, gh, xAt, yAt, line, area, pts };
  }, [analytics.accPoints]);

  // SVG Elo progression geometry
  const eloChart = useMemo(() => {
    const pts = activeRatingSeries.points;
    if (pts.length < 2) return null;
    const W = 520;
    const H = 156;
    const px = 38;
    const py = 16;
    const gw = W - px - 12;
    const gh = H - py - 22;
    const vals = pts.map((p) => p.y);
    const minV = Math.min(...vals) - 25;
    const maxV = Math.max(...vals) + 25;
    const span = Math.max(50, maxV - minV);
    const xAt = (i: number) => px + (i / (pts.length - 1)) * gw;
    const yAt = (v: number) => py + ((maxV - v) / span) * gh;
    const line = pts.map((p, i) => `${i === 0 ? 'M' : 'L'}${xAt(i).toFixed(1)},${yAt(p.y).toFixed(1)}`).join(' ');
    const area = `${line} L${xAt(pts.length - 1).toFixed(1)},${(py + gh).toFixed(1)} L${xAt(0).toFixed(1)},${(py + gh).toFixed(1)} Z`;
    return { W, H, px, py, gw, gh, minV, maxV, xAt, yAt, line, area, pts };
  }, [activeRatingSeries.points]);

  const totalMoveQuality =
    analytics.moveQuality.best +
    analytics.moveQuality.good +
    analytics.moveQuality.inaccuracy +
    analytics.moveQuality.mistake +
    analytics.moveQuality.blunder;

  return (
    <div className="space-y-5 max-w-[1440px] mx-auto w-full">
      {/* Header & Player Overview Bar */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 rounded-2xl bg-[#181612]/95 border border-white/10 p-4 sm:p-5 shadow-[0_14px_38px_rgba(0,0,0,0.38)]">
        <div className="flex items-center gap-3.5 min-w-0">
          <div className="w-12 h-12 rounded-xl bg-gradient-to-br from-[#3B2F1B] to-[#1A1610] border border-[#D4A84F]/50 flex items-center justify-center shrink-0 shadow-inner">
            <Crown className="w-6 h-6 text-[#E6BC64]" />
          </div>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              {editingName ? (
                <form
                  className="flex items-center gap-1.5"
                  onSubmit={(e) => {
                    e.preventDefault();
                    if (nameDraft.trim()) onUpdateUsername(nameDraft.trim());
                    setEditingName(false);
                  }}
                >
                  <input
                    type="text"
                    value={nameDraft}
                    onChange={(e) => setNameDraft(e.target.value)}
                    autoFocus
                    className="px-2 py-0.5 rounded bg-[#12110E] border border-[#D4A84F]/60 text-sm font-semibold text-[#F5EFE4] w-44"
                  />
                  <button
                    type="submit"
                    className="px-2.5 py-0.5 rounded bg-[#D4A84F] text-[#15130E] text-xs font-bold cursor-pointer"
                  >
                    Save
                  </button>
                </form>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    setNameDraft(profile.username);
                    setEditingName(true);
                  }}
                  className="font-display text-xl sm:text-2xl font-bold text-[#F6F1E8] hover:text-[#E6BC64] transition-colors truncate cursor-pointer"
                  title="Click to edit username"
                >
                  {profile.username}
                </button>
              )}
              <span className="px-2 py-0.5 rounded-md bg-[#D4A84F]/15 border border-[#D4A84F]/40 text-[11px] font-mono-tabular font-semibold text-[#E6BC64]">
                {headlineBucket.current} Elo ({headlineBucket.key.toUpperCase()})
              </span>
              <span className="hidden sm:inline-flex items-center gap-1 text-[11px] text-[#A89F91] font-mono-tabular">
                <Trophy className="w-3 h-3 text-[#D4A84F]" /> Peak {peakOverall}
              </span>
            </div>
            <p className="text-xs text-[#9E9689] mt-0.5">
              Performance Dashboard · Real saved game analytics &amp; Stockfish reviews
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <div className="inline-flex items-center p-0.5 rounded-lg bg-[#12110E] border border-white/10">
            {([['all', 'All'], ['30d', '30d'], ['7d', '7d']] as const).map(([id, label]) => (
              <button
                key={id}
                type="button"
                onClick={() => setDateRange(id)}
                className={`px-2.5 py-1 rounded-md text-xs font-semibold cursor-pointer ${
                  dateRange === id ? 'bg-[#D4A84F] text-[#15130E]' : 'text-[#9E9689] hover:text-[#F2EDE4]'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
          <button
            type="button"
            onClick={() => setRefreshTick((t) => t + 1)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#23201B] hover:bg-[#2F2B23] border border-white/10 text-xs font-medium text-[#E6DFD3] cursor-pointer"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Refresh</span>
          </button>
          <button
            type="button"
            onClick={onOpenSettings}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#23201B] hover:bg-[#2F2B23] border border-white/10 text-xs font-medium text-[#E6DFD3] cursor-pointer"
          >
            <Wrench className="w-3.5 h-3.5 text-[#D4A84F]" />
            <span>Settings</span>
          </button>
        </div>
      </div>

      {/* Row 1: 4 Primary KPI Cards (IMG_5574 layout) */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <div className="rounded-xl bg-[#181612]/95 border border-white/10 p-4 flex flex-col justify-between min-h-[108px]">
          <div className="flex items-start justify-between gap-2">
            <span className="text-xs text-[#A89F91] font-medium">Total Games</span>
            <BarChart3 className="w-4 h-4 text-[#D4A84F] shrink-0" />
          </div>
          <div className="font-mono-tabular text-2xl sm:text-3xl font-bold text-[#F5EFE4] mt-1">
            {analytics.totalGames}
          </div>
          <div className="text-[11px] text-[#8E8577]">
            Streak: <span className="text-[#E6BC64] font-semibold">{analytics.currentStreak}</span> ·{' '}
            {dateRange === 'all' ? 'All time' : `Last ${dateRange}`}
          </div>
        </div>

        <div className="rounded-xl bg-[#181612]/95 border border-white/10 p-4 flex flex-col justify-between min-h-[108px]">
          <div className="flex items-start justify-between gap-2">
            <span className="text-xs text-[#A89F91] font-medium">Win Rate</span>
            <Trophy className="w-4 h-4 text-[#E6BC64] shrink-0" />
          </div>
          <div className="font-mono-tabular text-2xl sm:text-3xl font-bold text-[#E6BC64] mt-1">
            {analytics.winRate !== null ? `${analytics.winRate.toFixed(1)}%` : '—'}
          </div>
          <div className="text-[11px] text-[#8E8577] font-mono-tabular">
            {analytics.wins}W · {analytics.draws}D · {analytics.losses}L
          </div>
        </div>

        <div className="rounded-xl bg-[#181612]/95 border border-white/10 p-4 flex flex-col justify-between min-h-[108px]">
          <div className="flex items-start justify-between gap-2">
            <span className="text-xs text-[#A89F91] font-medium">Avg Accuracy</span>
            <Target className="w-4 h-4 text-emerald-400 shrink-0" />
          </div>
          <div className="font-mono-tabular text-2xl sm:text-3xl font-bold text-[#F5EFE4] mt-1">
            {analytics.avgAccuracy !== null ? `${analytics.avgAccuracy.toFixed(1)}%` : '—'}
          </div>
          <div className="text-[11px] text-[#8E8577]">
            {analytics.accPoints.length > 0
              ? `From ${analytics.accPoints.length} reviewed game${analytics.accPoints.length === 1 ? '' : 's'}`
              : 'Run Game Review to score'}
          </div>
        </div>

        <div className="rounded-xl bg-[#181612]/95 border border-white/10 p-4 flex flex-col justify-between min-h-[108px]">
          <div className="flex items-start justify-between gap-2">
            <span className="text-xs text-[#A89F91] font-medium">Best Win</span>
            <Flame className="w-4 h-4 text-[#D4A84F] shrink-0" />
          </div>
          <div className="font-mono-tabular text-2xl sm:text-3xl font-bold text-[#F5EFE4] mt-1">
            {analytics.bestWinElo !== null ? analytics.bestWinElo : '—'}
          </div>
          <div className="text-[11px] text-[#8E8577]">
            Avg game: <span className="font-mono-tabular text-[#D6CEC0]">{formatDuration(analytics.avgDurationSec)}</span>
          </div>
        </div>
      </div>

      {/* Row 2: 4 Analytics Chart Cards (IMG_5574 middle row — swipe/stack on mobile, 2-col iPad, 4-col desktop) */}
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4">
        {/* Result Distribution */}
        <div className="rounded-xl bg-[#181612]/95 border border-white/10 p-4 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-xs font-semibold text-[#F2EDE4]">Result Distribution</h3>
            <span className="text-[10px] text-[#8E8577] font-mono-tabular">
              W {analytics.whiteWinRate !== null ? `${analytics.whiteWinRate}%` : '—'} · B{' '}
              {analytics.blackWinRate !== null ? `${analytics.blackWinRate}%` : '—'}
            </span>
          </div>
          <DonutChart
            centerValue={analytics.winRate !== null ? `${Math.round(analytics.winRate)}%` : '0%'}
            centerLabel="Win Rate"
            emptyText="Play games to see result splits."
            segments={[
              { label: 'Wins', value: analytics.wins, color: '#D4A84F' },
              { label: 'Draws', value: analytics.draws, color: '#7A7265' },
              { label: 'Losses', value: analytics.losses, color: '#C95A49' },
            ]}
          />
        </div>

        {/* Ending Distribution */}
        <div className="rounded-xl bg-[#181612]/95 border border-white/10 p-4 space-y-3">
          <h3 className="text-xs font-semibold text-[#F2EDE4]">Ending Distribution</h3>
          <DonutChart
            centerValue={String(analytics.totalGames)}
            centerLabel="Games"
            emptyText="No finished games recorded yet."
            segments={[
              { label: 'Checkmate', value: analytics.endings.checkmate, color: '#7BC436' },
              { label: 'Timeout', value: analytics.endings.timeout, color: '#E08C3E' },
              { label: 'Draw', value: analytics.endings.draw, color: '#8A8174' },
              { label: 'Other', value: analytics.endings.resignation + analytics.endings.other, color: '#C89B49' },
            ]}
          />
        </div>

        {/* Accuracy Trend */}
        <div className="rounded-xl bg-[#181612]/95 border border-white/10 p-4 space-y-2 flex flex-col">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-xs font-semibold text-[#F2EDE4]">Accuracy Trend</h3>
            <span className="font-mono-tabular text-[11px] text-[#E6BC64]">
              {hoverAccIdx !== null && analytics.accPoints[hoverAccIdx]
                ? `${analytics.accPoints[hoverAccIdx].acc.toFixed(1)}% · ${analytics.accPoints[hoverAccIdx].date}`
                : analytics.avgAccuracy !== null
                  ? `Avg ${analytics.avgAccuracy.toFixed(1)}%`
                  : '—'}
            </span>
          </div>
          {accChart ? (
            <svg
              viewBox={`0 0 ${accChart.W} ${accChart.H}`}
              className="w-full h-[132px] block"
              onMouseLeave={() => setHoverAccIdx(null)}
            >
              <defs>
                <linearGradient id="dashAccGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#D4A84F" stopOpacity="0.35" />
                  <stop offset="100%" stopColor="#D4A84F" stopOpacity="0.02" />
                </linearGradient>
              </defs>
              {[25, 50, 75, 100].map((v) => (
                <g key={v}>
                  <line
                    x1={accChart.px}
                    x2={accChart.W - 10}
                    y1={accChart.yAt(v)}
                    y2={accChart.yAt(v)}
                    stroke="rgba(255,255,255,0.07)"
                    strokeDasharray="3 3"
                  />
                  <text
                    x={accChart.px - 5}
                    y={accChart.yAt(v) + 3}
                    textAnchor="end"
                    fontSize="8"
                    fill="#787063"
                  >
                    {v}
                  </text>
                </g>
              ))}
              {accChart.area && <path d={accChart.area} fill="url(#dashAccGrad)" />}
              <path
                d={accChart.line}
                fill="none"
                stroke="#D4A84F"
                strokeWidth="2"
                strokeLinejoin="round"
                strokeLinecap="round"
              />
              {accChart.pts.map((p, i) => (
                <g
                  key={i}
                  onMouseEnter={() => setHoverAccIdx(i)}
                  className="cursor-pointer"
                >
                  <circle cx={accChart.xAt(i)} cy={accChart.yAt(p.acc)} r={9} fill="transparent" />
                  <circle
                    cx={accChart.xAt(i)}
                    cy={accChart.yAt(p.acc)}
                    r={hoverAccIdx === i ? 4.2 : 2.8}
                    fill={hoverAccIdx === i ? '#F7F2E9' : '#E6BC64'}
                    stroke="#14120F"
                    strokeWidth="1.2"
                  />
                </g>
              ))}
            </svg>
          ) : (
            <div className="flex-1 flex items-center justify-center text-center text-[11px] text-[#8E8577] h-[132px]">
              Analyze saved games with Game Review to plot real accuracy over time.
            </div>
          )}
        </div>

        {/* Move Quality Distribution */}
        <div className="rounded-xl bg-[#181612]/95 border border-white/10 p-4 space-y-3">
          <h3 className="text-xs font-semibold text-[#F2EDE4]">Move Quality Distribution</h3>
          <DonutChart
            centerValue={String(totalMoveQuality)}
            centerLabel="Moves"
            emptyText="Review a game to populate move quality."
            segments={[
              { label: 'Best+', value: analytics.moveQuality.best, color: '#7BC436' },
              { label: 'Good', value: analytics.moveQuality.good, color: '#9AB874' },
              { label: 'Inaccuracy', value: analytics.moveQuality.inaccuracy, color: '#F0C24B' },
              { label: 'Mistake', value: analytics.moveQuality.mistake, color: '#E08A3A' },
              { label: 'Blunder', value: analytics.moveQuality.blunder, color: '#D64F45' },
            ]}
          />
        </div>
      </div>

      {/* Row 3: Rating Progression & 5 Time-Control Rating Buckets */}
      <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_340px] gap-4">
        <div className="rounded-xl bg-[#181612]/95 border border-white/10 p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-semibold text-[#F2EDE4] flex items-center gap-2">
                <TrendingUp className="w-4 h-4 text-[#D4A84F]" />
                <span>Elo Progression</span>
              </h3>
              <p className="text-[11px] text-[#8E8577] mt-0.5">
                Current <span className="font-mono-tabular text-[#E6BC64] font-semibold">{activeRatingSeries.current}</span>
                {' · '}Peak <span className="font-mono-tabular text-[#F2EDE4]">{activeRatingSeries.peak}</span>
                {activeRatingSeries.dailyDelta !== null && (
                  <>
                    {' · '}Today{' '}
                    <span className={activeRatingSeries.dailyDelta >= 0 ? 'text-emerald-400 font-mono-tabular' : 'text-red-400 font-mono-tabular'}>
                      {activeRatingSeries.dailyDelta >= 0 ? `+${activeRatingSeries.dailyDelta}` : activeRatingSeries.dailyDelta}
                    </span>
                  </>
                )}
                {activeRatingSeries.weeklyDelta !== null && (
                  <>
                    {' · '}7d{' '}
                    <span className={activeRatingSeries.weeklyDelta >= 0 ? 'text-emerald-400 font-mono-tabular' : 'text-red-400 font-mono-tabular'}>
                      {activeRatingSeries.weeklyDelta >= 0 ? `+${activeRatingSeries.weeklyDelta}` : activeRatingSeries.weeklyDelta}
                    </span>
                  </>
                )}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-1 p-0.5 rounded-lg bg-[#12110E] border border-white/8">
              {(['bullet', 'blitz', 'rapid', 'classical', 'puzzles'] as const).map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setSelectedCategory(cat)}
                  className={`px-2 py-1 rounded text-[11px] font-semibold capitalize cursor-pointer ${
                    selectedCategory === cat ? 'bg-[#D4A84F] text-[#15130E]' : 'text-[#9E9689] hover:text-[#F2EDE4]'
                  }`}
                >
                  {cat}
                </button>
              ))}
            </div>
          </div>

          {eloChart ? (
            <svg
              viewBox={`0 0 ${eloChart.W} ${eloChart.H}`}
              className="w-full h-[160px] block"
              onMouseLeave={() => setHoverEloIdx(null)}
            >
              <defs>
                <linearGradient id="dashEloGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#E6BC64" stopOpacity="0.32" />
                  <stop offset="100%" stopColor="#E6BC64" stopOpacity="0.02" />
                </linearGradient>
              </defs>
              {[0, 0.5, 1].map((t) => {
                const val = Math.round(eloChart.minV + (1 - t) * (eloChart.maxV - eloChart.minV));
                const y = eloChart.py + t * eloChart.gh;
                return (
                  <g key={t}>
                    <line
                      x1={eloChart.px}
                      x2={eloChart.W - 12}
                      y1={y}
                      y2={y}
                      stroke="rgba(255,255,255,0.07)"
                      strokeDasharray="3 3"
                    />
                    <text x={eloChart.px - 6} y={y + 3} textAnchor="end" fontSize="9" fill="#8E8577">
                      {val}
                    </text>
                  </g>
                );
              })}
              <path d={eloChart.area} fill="url(#dashEloGrad)" />
              <path d={eloChart.line} fill="none" stroke="#E6BC64" strokeWidth="2.2" strokeLinejoin="round" />
              {eloChart.pts.map((p, i) => (
                <g key={i} onMouseEnter={() => setHoverEloIdx(i)} className="cursor-pointer">
                  <circle cx={eloChart.xAt(i)} cy={eloChart.yAt(p.y)} r={9} fill="transparent" />
                  <circle
                    cx={eloChart.xAt(i)}
                    cy={eloChart.yAt(p.y)}
                    r={hoverEloIdx === i ? 4.5 : 2.8}
                    fill={hoverEloIdx === i ? '#F7F2E9' : '#E6BC64'}
                    stroke="#14120F"
                    strokeWidth="1.2"
                  >
                    <title>
                      {p.label}: {p.y} ({p.delta >= 0 ? `+${p.delta}` : p.delta})
                    </title>
                  </circle>
                </g>
              ))}
            </svg>
          ) : (
            <div className="h-[156px] rounded-lg bg-[#13110E] border border-white/6 flex flex-col items-center justify-center gap-2 text-center px-4">
              <p className="text-xs text-[#9E9689]">
                Play at least 2 rated {selectedCategory} games to chart your Elo progression.
              </p>
              <button
                type="button"
                onClick={selectedCategory === 'puzzles' ? onTrainPuzzles : onPlayGame}
                className="px-3 py-1.5 rounded-md bg-[#D4A84F] text-[#15130E] text-xs font-bold cursor-pointer"
              >
                {selectedCategory === 'puzzles' ? 'Solve Puzzles' : 'Play Rated Bot Game'}
              </button>
            </div>
          )}
        </div>

        {/* 5 Rating Category Cards + Phase Accuracy */}
        <div className="rounded-xl bg-[#181612]/95 border border-white/10 p-4 space-y-2.5">
          <div className="text-xs font-semibold text-[#F2EDE4]">Ratings Breakdown</div>
          <div className="grid grid-cols-2 lg:grid-cols-1 gap-2">
            {(['bullet', 'blitz', 'rapid', 'classical'] as const).map((cat) => {
              const b = profile.ratings[cat];
              return (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setSelectedCategory(cat)}
                  className={`flex items-center justify-between px-3 py-2 rounded-lg border text-left cursor-pointer transition-colors ${
                    selectedCategory === cat
                      ? 'bg-[#282218] border-[#D4A84F]/60'
                      : 'bg-[#13110E] border-white/6 hover:border-white/20'
                  }`}
                >
                  <div>
                    <div className="text-[11px] font-semibold capitalize text-[#F2EDE4]">{cat}</div>
                    <div className="text-[10px] font-mono-tabular text-[#8E8577]">
                      {b.games}g · Peak {b.peak}
                    </div>
                  </div>
                  <div className="font-mono-tabular text-sm font-bold text-[#E6BC64]">{b.current}</div>
                </button>
              );
            })}
            <button
              type="button"
              onClick={() => setSelectedCategory('puzzles')}
              className={`col-span-2 lg:col-span-1 flex items-center justify-between px-3 py-2 rounded-lg border text-left cursor-pointer transition-colors ${
                selectedCategory === 'puzzles'
                  ? 'bg-[#282218] border-[#D4A84F]/60'
                  : 'bg-[#13110E] border-white/6 hover:border-white/20'
              }`}
            >
              <div>
                <div className="text-[11px] font-semibold text-[#F2EDE4]">Puzzles</div>
                <div className="text-[10px] font-mono-tabular text-[#8E8577]">
                  {puzzleProgress.solvedIds.length} solved · Best streak {puzzleProgress.bestStreak}
                </div>
              </div>
              <div className="font-mono-tabular text-sm font-bold text-emerald-400">
                {puzzleProgress.rating}
              </div>
            </button>
          </div>
          {(analytics.phaseAvg.opening !== null ||
            analytics.phaseAvg.middlegame !== null ||
            analytics.phaseAvg.endgame !== null) && (
            <div className="pt-2 border-t border-white/8 grid grid-cols-3 gap-1.5 text-center">
              {(
                [
                  ['Opening', analytics.phaseAvg.opening],
                  ['Mid', analytics.phaseAvg.middlegame],
                  ['Endgame', analytics.phaseAvg.endgame],
                ] as const
              ).map(([label, val]) => (
                <div key={label} className="rounded bg-[#12110E] py-1.5 px-1">
                  <div className="text-[9px] uppercase text-[#8E8577]">{label}</div>
                  <div className="font-mono-tabular text-xs font-bold text-[#F2EDE4]">
                    {val !== null ? `${val}%` : '—'}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Row 4: Top Openings & Grounded Coach Insights (IMG_5574 bottom row) */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="rounded-xl bg-[#181612]/95 border border-white/10 p-4 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-semibold text-[#F2EDE4]">Top Openings</h3>
            <button
              type="button"
              onClick={onOpenLibrary}
              className="text-[11px] text-[#D4A84F] hover:underline cursor-pointer"
            >
              Open Library →
            </button>
          </div>
          {analytics.topOpenings.length === 0 ? (
            <p className="text-xs text-[#8E8577] py-6 text-center">
              Save or complete games to track win rates by opening.
            </p>
          ) : (
            <div className="space-y-2.5">
              <div className="grid grid-cols-[minmax(0,1fr)_52px_110px] gap-2 text-[10px] uppercase tracking-wider text-[#8E8577] pb-1 border-b border-white/8">
                <span>Opening</span>
                <span className="text-right">Games</span>
                <span className="text-right">Win Rate</span>
              </div>
              {analytics.topOpenings.map((op) => {
                const wr = op.games > 0 ? Math.round((op.wins / op.games) * 100) : 0;
                return (
                  <div
                    key={op.name}
                    className="grid grid-cols-[minmax(0,1fr)_52px_110px] gap-2 items-center text-xs"
                  >
                    <span className="text-[#E8E1D4] truncate">
                      {op.eco ? <span className="font-mono-tabular text-[#D4A84F] mr-1.5">{op.eco}</span> : null}
                      {op.name}
                    </span>
                    <span className="font-mono-tabular text-right text-[#A89F91]">{op.games}</span>
                    <div className="flex items-center gap-2">
                      <div className="flex-1 h-2 rounded-full bg-[#12110E] overflow-hidden">
                        <div className="h-full bg-[#D4A84F] rounded-full" style={{ width: `${wr}%` }} />
                      </div>
                      <span className="font-mono-tabular text-[11px] text-[#F2EDE4] w-8 text-right">
                        {wr}%
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        <div className="rounded-xl bg-[#181612]/95 border border-white/10 p-4 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-semibold text-[#F2EDE4]">Coach Insights</h3>
            <span className="text-[10px] text-[#D4A84F] font-semibold">Grounded in Saved Data</span>
          </div>
          <div className="space-y-3">
            {analytics.insights.map((ins, i) => (
              <div key={i} className="flex items-start gap-2.5">
                <Award className="w-4 h-4 text-[#D4A84F] shrink-0 mt-0.5" />
                <div className="min-w-0">
                  <div className="text-xs font-semibold text-[#F4EFE6]">{ins.title}</div>
                  <p className="text-[11px] text-[#B8AFA0] leading-relaxed mt-0.5">{ins.body}</p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Row 5: Full Saved Game History Table (Responsive desktop table / mobile cards) */}
      <div className="rounded-xl bg-[#181612]/95 border border-white/10 p-4 space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
          <h3 className="text-sm font-semibold text-[#F2EDE4] flex items-center gap-2">
            <User className="w-4 h-4 text-[#D4A84F]" />
            <span>Game History ({filteredHistory.length})</span>
          </h3>
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative flex-1 sm:w-52">
              <Search className="w-3.5 h-3.5 text-[#8E8577] absolute left-2.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search games or openings…"
                className="w-full pl-8 pr-2.5 py-1.5 rounded-lg bg-[#12110E] border border-white/10 text-xs text-[#F2EDE4] focus:outline-none focus:border-[#D4A84F]/60"
              />
            </div>
            <select
              value={outcomeFilter}
              onChange={(e) => setOutcomeFilter(e.target.value as OutcomeFilter)}
              aria-label="Filter game result"
              className="px-2.5 py-1.5 rounded-lg bg-[#12110E] border border-white/10 text-xs text-[#E6DFD3] cursor-pointer"
            >
              <option value="all">All Results</option>
              <option value="win">Wins</option>
              <option value="draw">Draws</option>
              <option value="loss">Losses</option>
              <option value="favorites">Favorites</option>
            </select>
            <select
              value={sortMode}
              onChange={(e) => setSortMode(e.target.value as SortMode)}
              aria-label="Sort games"
              className="px-2.5 py-1.5 rounded-lg bg-[#12110E] border border-white/10 text-xs text-[#E6DFD3] cursor-pointer"
            >
              <option value="newest">Newest</option>
              <option value="accuracy">Highest Acc</option>
              <option value="moves">Longest</option>
            </select>
          </div>
        </div>

        {filteredHistory.length === 0 ? (
          <div className="py-8 text-center text-xs text-[#8E8577]">
            No games match your current filter. Completed games automatically appear here.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse min-w-[640px] hidden md:table">
              <thead>
                <tr className="text-[10px] uppercase tracking-wider text-[#8E8577] border-b border-white/10">
                  <th className="py-2 pr-3 font-medium">Game / Opponent</th>
                  <th className="py-2 px-2 font-medium">Result</th>
                  <th className="py-2 px-2 font-medium">Δ Elo</th>
                  <th className="py-2 px-2 font-medium">Accuracy</th>
                  <th className="py-2 px-2 font-medium">Opening</th>
                  <th className="py-2 px-2 font-medium">Duration</th>
                  <th className="py-2 px-2 font-medium">Date</th>
                  <th className="py-2 pl-2 text-right font-medium">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/6 text-xs">
                {filteredHistory.slice(0, 30).map((g) => {
                  const acc = getPlayerAccuracy(g);
                  const outcome = getPlayerOutcome(g);
                  return (
                    <tr key={g.id} className="hover:bg-white/[0.025]">
                      <td className="py-2.5 pr-3 max-w-[210px]">
                        <div className="font-semibold text-[#F2EDE4] truncate">{g.title}</div>
                        <div className="text-[10px] text-[#8E8577] truncate">
                          {g.white} vs {g.black}
                        </div>
                      </td>
                      <td className="py-2.5 px-2">
                        <span
                          className={`px-1.5 py-0.5 rounded font-mono-tabular text-[11px] font-semibold ${
                            outcome === 'win'
                              ? 'bg-emerald-500/15 text-emerald-300'
                              : outcome === 'loss'
                                ? 'bg-red-500/15 text-red-300'
                                : 'bg-white/10 text-[#D6CEC0]'
                          }`}
                        >
                          {g.result}
                        </span>
                      </td>
                      <td className="py-2.5 px-2 font-mono-tabular">
                        {typeof g.ratingDelta === 'number' ? (
                          <span className={g.ratingDelta >= 0 ? 'text-emerald-400' : 'text-red-400'}>
                            {g.ratingDelta >= 0 ? `+${g.ratingDelta}` : g.ratingDelta}
                          </span>
                        ) : (
                          <span className="text-[#6E6659]">—</span>
                        )}
                      </td>
                      <td className="py-2.5 px-2 font-mono-tabular text-[#E6BC64]">
                        {acc !== null ? `${Math.round(acc)}%` : '—'}
                      </td>
                      <td className="py-2.5 px-2 text-[#B8AFA0] max-w-[160px] truncate">
                        {g.openingName || '—'}
                      </td>
                      <td className="py-2.5 px-2 font-mono-tabular text-[#9E9689]">
                        <span className="inline-flex items-center gap-1">
                          <Clock className="w-3 h-3" />
                          {formatDuration(g.durationSec)}
                        </span>
                      </td>
                      <td className="py-2.5 px-2 font-mono-tabular text-[#9E9689]">{g.date}</td>
                      <td className="py-2.5 pl-2">
                        <div className="flex items-center justify-end gap-1">
                          <button
                            type="button"
                            onClick={() => onToggleFavoriteGame(g.id)}
                            className={`p-1.5 rounded bg-[#23201B] hover:bg-[#322D25] cursor-pointer ${
                              g.favorite ? 'text-[#F2C94C]' : 'text-[#8E8577]'
                            }`}
                            title="Favorite"
                          >
                            <Star className="w-3.5 h-3.5" fill={g.favorite ? 'currentColor' : 'none'} />
                          </button>
                          <button
                            type="button"
                            onClick={() => onReplayGame(g)}
                            className="px-2 py-1 rounded bg-[#23201B] hover:bg-[#322D25] text-[11px] text-[#F2EDE4] inline-flex items-center gap-1 cursor-pointer"
                          >
                            <Play className="w-3 h-3" /> Replay
                          </button>
                          <button
                            type="button"
                            onClick={() => onReviewGame(g)}
                            className="px-2 py-1 rounded bg-[#D4A84F]/18 hover:bg-[#D4A84F]/30 border border-[#D4A84F]/40 text-[11px] font-semibold text-[#E6BC64] cursor-pointer"
                          >
                            Review
                          </button>
                          <button
                            type="button"
                            onClick={() => onDeleteSavedGame(g.id)}
                            className="p-1.5 rounded bg-[#23201B] hover:bg-red-950/70 text-[#8E8577] hover:text-red-300 cursor-pointer"
                            title="Delete"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>

            {/* Mobile Card List (no horizontal scrolling!) */}
            <div className="md:hidden space-y-2">
              {filteredHistory.slice(0, 20).map((g) => {
                const acc = getPlayerAccuracy(g);
                return (
                  <div
                    key={g.id}
                    className="rounded-lg bg-[#13110E] border border-white/8 p-3 space-y-2"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="text-xs font-semibold text-[#F2EDE4] truncate">{g.title}</div>
                        <div className="text-[10px] text-[#8E8577] font-mono-tabular mt-0.5">
                          {g.date} · {g.movesCount} plies · {formatDuration(g.durationSec)}
                        </div>
                      </div>
                      <span className="px-1.5 py-0.5 rounded bg-[#26221B] text-[10px] font-mono-tabular text-[#E6BC64] shrink-0">
                        {g.result}
                      </span>
                    </div>
                    <div className="flex items-center justify-between gap-2">
                      <div className="text-[10px] text-[#A89F91] truncate">
                        {g.openingName || 'Standard'}
                        {acc !== null ? ` · Acc ${Math.round(acc)}%` : ''}
                        {typeof g.ratingDelta === 'number'
                          ? ` · ${g.ratingDelta >= 0 ? `+${g.ratingDelta}` : g.ratingDelta}`
                          : ''}
                      </div>
                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() => onReplayGame(g)}
                          className="px-2 py-1 rounded bg-[#23201B] text-[10px] text-[#F2EDE4] cursor-pointer"
                        >
                          Replay
                        </button>
                        <button
                          type="button"
                          onClick={() => onReviewGame(g)}
                          className="px-2 py-1 rounded bg-[#D4A84F] text-[10px] font-bold text-[#15130E] cursor-pointer"
                        >
                          Review
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
