import React, { useMemo, useState } from 'react';
import {
  Bookmark,
  BarChart3,
  FolderOpen,
  NotebookPen,
  Save,
  Search,
  Star,
  Trash2,
  Upload,
} from 'lucide-react';
import type { FavoritePosition, PuzzleProgress, SavedGame } from '../types/chess';

interface LibraryStatsPanelProps {
  savedGames: SavedGame[];
  favoritePositions: FavoritePosition[];
  puzzleProgress: PuzzleProgress;
  currentMoveCount: number;
  currentFen: string;
  currentOpeningName?: string;
  currentWhiteAccuracy?: number;
  currentBlackAccuracy?: number;
  initialSubTab?: 'games' | 'positions' | 'stats';
  onSaveCurrentGame: (title: string, result: SavedGame['result']) => void;
  onLoadSavedGame: (game: SavedGame) => void;
  onDeleteSavedGame: (id: string) => void;
  onToggleFavoriteGame?: (id: string) => void;
  onUpdateGameNotes?: (id: string, notes: string) => void;
  onSaveFavoritePosition: (label: string) => void;
  onLoadFavoritePosition: (fen: string) => void;
  onDeleteFavoritePosition: (id: string) => void;
}

type DateRange = 'all' | '7d' | '30d';
type ResultFilter = 'all' | '1-0' | '0-1' | '1/2-1/2' | 'favorites';

export const LibraryStatsPanel: React.FC<LibraryStatsPanelProps> = ({
  savedGames,
  favoritePositions,
  puzzleProgress,
  currentMoveCount,
  currentOpeningName,
  currentWhiteAccuracy,
  currentBlackAccuracy,
  initialSubTab = 'games',
  onSaveCurrentGame,
  onLoadSavedGame,
  onDeleteSavedGame,
  onToggleFavoriteGame,
  onUpdateGameNotes,
  onSaveFavoritePosition,
  onLoadFavoritePosition,
  onDeleteFavoritePosition,
}) => {
  const [subTab, setSubTab] = useState<'games' | 'positions' | 'stats'>(initialSubTab);
  const [titleInput, setTitleInput] = useState('');
  const [resultInput, setResultInput] = useState<SavedGame['result']>('*');
  const [favLabel, setFavLabel] = useState('');
  const [query, setQuery] = useState('');
  const [resultFilter, setResultFilter] = useState<ResultFilter>('all');
  const [dateRange, setDateRange] = useState<DateRange>('all');
  const [editingNoteId, setEditingNoteId] = useState<string | null>(null);
  const [noteDraft, setNoteDraft] = useState('');

  React.useEffect(() => {
    setSubTab(initialSubTab);
  }, [initialSubTab]);

  const dateFilteredGames = useMemo(() => {
    if (dateRange === 'all') return savedGames;
    const cutoff = Date.now() - (dateRange === '7d' ? 7 : 30) * 86_400_000;
    return savedGames.filter((g) => (g.createdAt || Date.parse(g.date) || 0) >= cutoff);
  }, [savedGames, dateRange]);

  const filteredGames = useMemo(() => {
    const q = query.trim().toLowerCase();
    return dateFilteredGames.filter((g) => {
      if (resultFilter === 'favorites' && !g.favorite) return false;
      if (resultFilter !== 'all' && resultFilter !== 'favorites' && g.result !== resultFilter) {
        return false;
      }
      if (!q) return true;
      return (
        g.title.toLowerCase().includes(q) ||
        (g.openingName ?? '').toLowerCase().includes(q) ||
        (g.eco ?? '').toLowerCase().includes(q) ||
        (g.notes ?? '').toLowerCase().includes(q) ||
        g.result.includes(q)
      );
    });
  }, [dateFilteredGames, query, resultFilter]);

  const stats = useMemo(() => {
    const pool = dateFilteredGames;
    const totalGames = pool.length;
    const wins = pool.filter((g) => g.result === '1-0').length;
    const losses = pool.filter((g) => g.result === '0-1').length;
    const draws = pool.filter((g) => g.result === '1/2-1/2').length;
    const decided = wins + losses + draws;
    const whiteWinRate = decided > 0 ? Math.round((wins / decided) * 100) : null;

    const wAccs = pool.map((g) => g.whiteAccuracy).filter((v): v is number => typeof v === 'number');
    const bAccs = pool.map((g) => g.blackAccuracy).filter((v): v is number => typeof v === 'number');
    const avgW = wAccs.length > 0 ? Math.round(wAccs.reduce((a, b) => a + b, 0) / wAccs.length) : null;
    const avgB = bAccs.length > 0 ? Math.round(bAccs.reduce((a, b) => a + b, 0) / bAccs.length) : null;
    const totalBlunders = pool.reduce((sum, g) => sum + (g.blunders ?? 0), 0);

    // Trend points strictly from reviewed saved games (oldest -> newest)
    const trendPoints = [...pool]
      .filter((g) => typeof g.whiteAccuracy === 'number' || typeof g.blackAccuracy === 'number')
      .sort((a, b) => (a.createdAt || 0) - (b.createdAt || 0))
      .slice(-12)
      .map((g, idx) => ({
        idx,
        label: g.date.slice(5),
        w: typeof g.whiteAccuracy === 'number' ? Math.round(g.whiteAccuracy) : null,
        b: typeof g.blackAccuracy === 'number' ? Math.round(g.blackAccuracy) : null,
      }));

    // Opening performance breakdown from actual saved games
    const openingMap = new Map<string, { name: string; games: number; wWins: number; draws: number; bWins: number }>();
    for (const g of pool) {
      const key = g.openingName ? `${g.eco ? `${g.eco} ` : ''}${g.openingName}` : 'Unclassified';
      const entry = openingMap.get(key) ?? { name: key, games: 0, wWins: 0, draws: 0, bWins: 0 };
      entry.games += 1;
      if (g.result === '1-0') entry.wWins += 1;
      else if (g.result === '0-1') entry.bWins += 1;
      else if (g.result === '1/2-1/2') entry.draws += 1;
      openingMap.set(key, entry);
    }
    const openingRows = [...openingMap.values()].sort((a, b) => b.games - a.games).slice(0, 5);

    // Best accuracy performances
    const bestGames = [...pool]
      .filter((g) => typeof g.whiteAccuracy === 'number' || typeof g.blackAccuracy === 'number')
      .map((g) => ({
        id: g.id,
        title: g.title,
        bestAcc: Math.max(g.whiteAccuracy ?? 0, g.blackAccuracy ?? 0),
        side: (g.whiteAccuracy ?? 0) >= (g.blackAccuracy ?? 0) ? 'White' : 'Black',
        game: g,
      }))
      .sort((a, b) => b.bestAcc - a.bestAcc)
      .slice(0, 3);

    const themeRows = Object.entries(puzzleProgress.themeStats)
      .map(([theme, data]) => ({
        theme: theme.replace(/_/g, ' '),
        attempts: data.attempts,
        solved: data.solved,
        rate: data.attempts > 0 ? Math.round((data.solved / data.attempts) * 100) : 0,
      }))
      .sort((a, b) => b.attempts - a.attempts)
      .slice(0, 6);

    const commonMistakes = [...themeRows].filter((r) => r.attempts >= 2 && r.rate < 75).sort((a, b) => a.rate - b.rate).slice(0, 3);

    return {
      totalGames,
      wins,
      losses,
      draws,
      whiteWinRate,
      avgW,
      avgB,
      totalBlunders,
      trendPoints,
      openingRows,
      bestGames,
      themeRows,
      commonMistakes,
    };
  }, [dateFilteredGames, puzzleProgress.themeStats]);

  // SVG path helper for accuracy trend
  const trendSvg = useMemo(() => {
    const pts = stats.trendPoints;
    if (pts.length < 2) return null;
    const W = 280;
    const H = 76;
    const padX = 8;
    const padY = 8;
    const xAt = (i: number) => padX + (i / (pts.length - 1)) * (W - padX * 2);
    const yAt = (v: number) => padY + ((100 - Math.max(0, Math.min(100, v))) / 100) * (H - padY * 2);

    const buildPath = (key: 'w' | 'b') => {
      const valid = pts.map((p, i) => ({ x: xAt(i), y: p[key] !== null ? yAt(p[key] as number) : null })).filter((p) => p.y !== null) as Array<{ x: number; y: number }>;
      if (valid.length < 2) return '';
      return valid.map((p, i) => `${i === 0 ? 'M' : 'L'}${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ');
    };
    return { W, H, wPath: buildPath('w'), bPath: buildPath('b'), xAt, yAt, pts };
  }, [stats.trendPoints]);

  return (
    <div className="flex flex-col gap-3">
      {/* Sub-navigation */}
      <div className="grid grid-cols-3 gap-1 p-0.5 rounded-md bg-[#141310] border border-white/8">
        {(
          [
            ['games', 'Games', FolderOpen],
            ['positions', 'Bookmarks', Bookmark],
            ['stats', 'Stats', BarChart3],
          ] as const
        ).map(([id, label, Icon]) => (
          <button
            key={id}
            type="button"
            onClick={() => setSubTab(id)}
            className={`py-1.5 rounded text-[11px] font-medium inline-flex items-center justify-center gap-1 cursor-pointer ${
              subTab === id ? 'bg-[#2D2922] text-[#D4A84F] font-semibold' : 'text-[#968E80] hover:text-[#F2EDE4]'
            }`}
          >
            <Icon className="w-3.5 h-3.5" />
            <span>{label}</span>
          </button>
        ))}
      </div>

      {/* Date range filter */}
      {savedGames.length > 0 && subTab !== 'positions' && (
        <div className="flex items-center justify-between gap-2 text-[10px]">
          <span className="text-[#9E9689] uppercase tracking-wider font-semibold">Range</span>
          <div className="inline-flex items-center p-0.5 rounded bg-[#141310] border border-white/8">
            {([['all', 'All Time'], ['30d', '30 Days'], ['7d', '7 Days']] as const).map(([id, label]) => (
              <button
                key={id}
                type="button"
                onClick={() => setDateRange(id)}
                className={`px-2 py-0.5 rounded font-medium cursor-pointer ${
                  dateRange === id ? 'bg-[#D4A84F] text-[#15130E] font-semibold' : 'text-[#9E9689] hover:text-[#F2EDE4]'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>
      )}

      {subTab === 'games' && (
        <div className="space-y-3">
          {/* Save Current Game */}
          <div className="rounded-lg bg-[#1C1A16] border border-[#D4A84F]/25 p-3 space-y-2">
            <div className="flex items-center justify-between text-xs">
              <span className="font-semibold text-[#F2EDE4]">Save Current Game</span>
              <span className="font-mono-tabular text-[11px] text-[#9E9689]">
                {currentMoveCount} plies
              </span>
            </div>
            <div className="flex gap-1.5">
              <input
                type="text"
                value={titleInput}
                onChange={(e) => setTitleInput(e.target.value)}
                placeholder={currentOpeningName || 'Game title…'}
                className="flex-1 min-w-0 px-2.5 py-1.5 rounded bg-[#141310] border border-white/10 text-xs text-[#F2EDE4] focus:outline-none focus:border-[#D4A84F]/60"
              />
              <select
                value={resultInput}
                onChange={(e) => setResultInput(e.target.value as SavedGame['result'])}
                aria-label="Game result"
                className="px-2 py-1.5 rounded bg-[#141310] border border-white/10 text-xs font-mono-tabular text-[#E6DFD3] cursor-pointer"
              >
                <option value="*">*</option>
                <option value="1-0">1-0</option>
                <option value="0-1">0-1</option>
                <option value="1/2-1/2">½-½</option>
              </select>
            </div>
            <button
              type="button"
              disabled={currentMoveCount === 0}
              onClick={() => {
                const defaultTitle =
                  titleInput.trim() || currentOpeningName || `Game ${new Date().toLocaleDateString()}`;
                onSaveCurrentGame(defaultTitle, resultInput);
                setTitleInput('');
              }}
              className="w-full py-1.5 rounded-md bg-[#D4A84F] hover:bg-[#E2BA64] disabled:opacity-40 text-[#141310] text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <Save className="w-3.5 h-3.5" />
              <span>
                Save Game
                {typeof currentWhiteAccuracy === 'number' && typeof currentBlackAccuracy === 'number'
                  ? ` (${Math.round(currentWhiteAccuracy)}% / ${Math.round(currentBlackAccuracy)}%)`
                  : ''}
              </span>
            </button>
          </div>

          {/* Search & Result filters */}
          {savedGames.length > 0 && (
            <div className="space-y-1.5">
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-[#8E8577] absolute left-2.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Search games, openings, notes…"
                  className="w-full pl-8 pr-3 py-1.5 rounded bg-[#141310] border border-white/10 text-xs text-[#F2EDE4] focus:outline-none focus:border-[#D4A84F]/60"
                />
              </div>
              <div className="flex flex-wrap gap-1">
                {(
                  [
                    ['all', 'All'],
                    ['favorites', 'Favorites'],
                    ['1-0', '1-0'],
                    ['1/2-1/2', '½-½'],
                    ['0-1', '0-1'],
                  ] as const
                ).map(([id, label]) => (
                  <button
                    key={id}
                    type="button"
                    onClick={() => setResultFilter(id)}
                    className={`px-2 py-0.5 rounded text-[10px] font-medium cursor-pointer border ${
                      resultFilter === id
                        ? 'bg-[#D4A84F]/20 border-[#D4A84F]/60 text-[#E6BC64]'
                        : 'bg-[#141310] border-white/8 text-[#9E9689] hover:text-[#F2EDE4]'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Game List */}
          <div className="max-h-[360px] overflow-y-auto flex flex-col gap-1.5 pr-0.5">
            {filteredGames.length === 0 ? (
              <div className="rounded-lg bg-[#1C1A16] border border-white/8 p-4 text-center text-xs text-[#9E9689]">
                {savedGames.length === 0
                  ? 'No saved games yet. Completed games auto-save here, or save manually above.'
                  : 'No saved games match your filter.'}
              </div>
            ) : (
              filteredGames.map((g) => (
                <div
                  key={g.id}
                  className="rounded-lg bg-[#1C1A16] border border-white/8 p-2.5 space-y-1.5"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5">
                        <span className="text-xs font-semibold text-[#F2EDE4] truncate">{g.title}</span>
                        <span className="px-1.5 py-0.5 rounded bg-[#2A2620] text-[10px] font-mono-tabular text-[#D4A84F] shrink-0">
                          {g.result}
                        </span>
                      </div>
                      <div className="text-[10px] text-[#9E9689] font-mono-tabular mt-0.5">
                        {g.date} · {g.movesCount} plies
                        {g.eco ? ` · ${g.eco}` : ''}
                        {g.opponentElo ? ` · ${g.opponentElo} Elo` : ''}
                      </div>
                      {typeof g.whiteAccuracy === 'number' && typeof g.blackAccuracy === 'number' && (
                        <div className="text-[10px] text-emerald-400 font-mono-tabular mt-0.5">
                          Accuracy: W {Math.round(g.whiteAccuracy)}% · B {Math.round(g.blackAccuracy)}%
                        </div>
                      )}
                      {g.notes && editingNoteId !== g.id && (
                        <p className="text-[10px] text-[#D6CEC0] italic mt-1 leading-snug">
                          “{g.notes}”
                        </p>
                      )}
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      {onToggleFavoriteGame && (
                        <button
                          type="button"
                          onClick={() => onToggleFavoriteGame(g.id)}
                          className={`p-1.5 rounded bg-[#2A2620] hover:bg-[#3A3429] cursor-pointer ${
                            g.favorite ? 'text-[#F2C94C]' : 'text-[#8E8577]'
                          }`}
                          title={g.favorite ? 'Unfavorite game' : 'Favorite game'}
                          aria-label={`Favorite ${g.title}`}
                        >
                          <Star className="w-3.5 h-3.5" fill={g.favorite ? 'currentColor' : 'none'} />
                        </button>
                      )}
                      {onUpdateGameNotes && (
                        <button
                          type="button"
                          onClick={() => {
                            if (editingNoteId === g.id) {
                              setEditingNoteId(null);
                            } else {
                              setEditingNoteId(g.id);
                              setNoteDraft(g.notes ?? '');
                            }
                          }}
                          className="p-1.5 rounded bg-[#2A2620] hover:bg-[#3A3429] text-[#A89F91] hover:text-[#F2EDE4] cursor-pointer"
                          title="Edit game notes"
                          aria-label={`Notes for ${g.title}`}
                        >
                          <NotebookPen className="w-3.5 h-3.5" />
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => onLoadSavedGame(g)}
                        className="p-1.5 rounded bg-[#2A2620] hover:bg-[#D4A84F] text-[#F2EDE4] hover:text-[#141310] cursor-pointer"
                        title="Replay game on board"
                        aria-label={`Load ${g.title}`}
                      >
                        <Upload className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onDeleteSavedGame(g.id)}
                        className="p-1.5 rounded bg-[#2A2620] hover:bg-red-900/70 text-[#A89F91] hover:text-red-200 cursor-pointer"
                        title="Delete saved game"
                        aria-label={`Delete ${g.title}`}
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                  {editingNoteId === g.id && onUpdateGameNotes && (
                    <div className="flex gap-1.5 pt-1 border-t border-white/6">
                      <input
                        type="text"
                        value={noteDraft}
                        onChange={(e) => setNoteDraft(e.target.value)}
                        placeholder="Add game note…"
                        className="flex-1 min-w-0 px-2 py-1 rounded bg-[#141310] border border-white/10 text-[11px] text-[#F2EDE4]"
                      />
                      <button
                        type="button"
                        onClick={() => {
                          onUpdateGameNotes(g.id, noteDraft.trim());
                          setEditingNoteId(null);
                        }}
                        className="px-2.5 py-1 rounded bg-[#D4A84F] text-[#141310] text-[10px] font-semibold cursor-pointer"
                      >
                        Save
                      </button>
                    </div>
                  )}
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {subTab === 'positions' && (
        <div className="space-y-3">
          <div className="rounded-lg bg-[#1C1A16] border border-white/8 p-3 space-y-2">
            <div className="text-xs font-semibold text-[#F2EDE4]">Bookmark Current Position</div>
            <div className="flex gap-1.5">
              <input
                type="text"
                value={favLabel}
                onChange={(e) => setFavLabel(e.target.value)}
                placeholder={currentOpeningName || 'Position label…'}
                className="flex-1 min-w-0 px-2.5 py-1.5 rounded bg-[#141310] border border-white/10 text-xs text-[#F2EDE4] focus:outline-none focus:border-[#D4A84F]/60"
              />
              <button
                type="button"
                onClick={() => {
                  onSaveFavoritePosition(favLabel.trim() || currentOpeningName || 'Bookmarked Position');
                  setFavLabel('');
                }}
                className="px-3 py-1.5 rounded bg-[#D4A84F] hover:bg-[#E2BA64] text-[#141310] text-xs font-semibold cursor-pointer shrink-0"
              >
                Save
              </button>
            </div>
          </div>

          <div className="max-h-[340px] overflow-y-auto flex flex-col gap-1.5 pr-0.5">
            {favoritePositions.length === 0 ? (
              <div className="rounded-lg bg-[#1C1A16] border border-white/8 p-4 text-center text-xs text-[#9E9689]">
                No bookmarked positions yet.
              </div>
            ) : (
              favoritePositions.map((fp) => (
                <div
                  key={fp.id}
                  className="rounded-lg bg-[#1C1A16] border border-white/8 p-2.5 flex items-center justify-between gap-2"
                >
                  <div className="min-w-0 flex-1">
                    <div className="text-xs font-semibold text-[#F2EDE4] truncate">{fp.label}</div>
                    <div className="text-[10px] text-[#8E8577] font-mono-tabular truncate">{fp.fen}</div>
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => onLoadFavoritePosition(fp.fen)}
                      className="px-2 py-1 rounded bg-[#2A2620] hover:bg-[#D4A84F] text-[11px] text-[#F2EDE4] hover:text-[#141310] cursor-pointer"
                    >
                      Load
                    </button>
                    <button
                      type="button"
                      onClick={() => onDeleteFavoritePosition(fp.id)}
                      className="p-1.5 rounded bg-[#2A2620] hover:bg-red-900/70 text-[#A89F91] hover:text-red-200 cursor-pointer"
                      aria-label={`Delete ${fp.label}`}
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {subTab === 'stats' && (
        <div className="space-y-3">
          <div className="grid grid-cols-2 gap-2">
            <div className="rounded-lg bg-[#1C1A16] border border-white/8 p-3">
              <div className="text-[10px] uppercase tracking-wider text-[#9E9689]">Saved Games</div>
              <div className="font-mono-tabular text-xl font-bold text-[#F2EDE4] mt-0.5">
                {stats.totalGames}
              </div>
              <div className="text-[10px] font-mono-tabular text-[#A89F91] mt-1">
                1-0: {stats.wins} · ½: {stats.draws} · 0-1: {stats.losses}
              </div>
              {stats.whiteWinRate !== null && (
                <div className="text-[10px] font-mono-tabular text-[#E6BC64] mt-0.5">
                  White win rate: {stats.whiteWinRate}%
                </div>
              )}
            </div>
            <div className="rounded-lg bg-[#1C1A16] border border-white/8 p-3">
              <div className="text-[10px] uppercase tracking-wider text-[#9E9689]">Puzzle Rating</div>
              <div className="font-mono-tabular text-xl font-bold text-[#F2C94C] mt-0.5">
                {puzzleProgress.rating}
              </div>
              <div className="text-[10px] font-mono-tabular text-emerald-400 mt-1">
                {puzzleProgress.solvedIds.length} solved · best {puzzleProgress.bestStreak}
              </div>
              <div className="text-[10px] font-mono-tabular text-[#9E9689] mt-0.5">
                Blunders logged: {stats.totalBlunders}
              </div>
            </div>
          </div>

          {/* Performance by Color */}
          <div className="rounded-lg bg-[#1C1A16] border border-white/8 p-3 space-y-1.5">
            <div className="text-xs font-semibold text-[#F2EDE4]">Performance by Color</div>
            <div className="grid grid-cols-2 gap-2 text-xs font-mono-tabular">
              <div className="px-2.5 py-1.5 rounded bg-[#141310] flex items-center justify-between">
                <span className="text-[#A89F91]">White Avg</span>
                <span className="text-[#F2EDE4] font-bold">{stats.avgW !== null ? `${stats.avgW}%` : '—'}</span>
              </div>
              <div className="px-2.5 py-1.5 rounded bg-[#141310] flex items-center justify-between">
                <span className="text-[#A89F91]">Black Avg</span>
                <span className="text-[#F2EDE4] font-bold">{stats.avgB !== null ? `${stats.avgB}%` : '—'}</span>
              </div>
            </div>
          </div>

          {/* Interactive SVG Accuracy Trend (real reviewed games only) */}
          {trendSvg && (
            <div className="rounded-lg bg-[#1C1A16] border border-white/8 p-3 space-y-2">
              <div className="flex items-center justify-between text-xs">
                <span className="font-semibold text-[#F2EDE4]">Accuracy Trend</span>
                <span className="text-[10px] font-mono-tabular text-[#9E9689]">
                  <span className="text-[#F2EDE4]">● W</span> · <span className="text-[#D4A84F]">● B</span>
                </span>
              </div>
              <svg viewBox={`0 0 ${trendSvg.W} ${trendSvg.H}`} className="w-full h-20">
                {[25, 50, 75].map((pct) => {
                  const y = trendSvg.yAt(pct);
                  return (
                    <line
                      key={pct}
                      x1={8}
                      x2={trendSvg.W - 8}
                      y1={y}
                      y2={y}
                      stroke="rgba(255,255,255,0.08)"
                      strokeDasharray="3 3"
                    />
                  );
                })}
                {trendSvg.wPath && (
                  <path d={trendSvg.wPath} fill="none" stroke="#F2EDE4" strokeWidth={2} />
                )}
                {trendSvg.bPath && (
                  <path d={trendSvg.bPath} fill="none" stroke="#D4A84F" strokeWidth={2} />
                )}
                {trendSvg.pts.map((p) => (
                  <g key={p.idx}>
                    {p.w !== null && (
                      <circle cx={trendSvg.xAt(p.idx)} cy={trendSvg.yAt(p.w)} r={2.5} fill="#F2EDE4" />
                    )}
                    {p.b !== null && (
                      <circle cx={trendSvg.xAt(p.idx)} cy={trendSvg.yAt(p.b)} r={2.5} fill="#D4A84F" />
                    )}
                  </g>
                ))}
              </svg>
            </div>
          )}

          {/* Opening Performance */}
          {stats.openingRows.length > 0 && (
            <div className="rounded-lg bg-[#1C1A16] border border-white/8 p-3 space-y-1.5">
              <div className="text-xs font-semibold text-[#F2EDE4]">Opening Performance</div>
              <div className="space-y-1">
                {stats.openingRows.map((op) => (
                  <div
                    key={op.name}
                    className="flex items-center justify-between gap-2 text-[11px] px-2 py-1 rounded bg-[#141310]"
                  >
                    <span className="text-[#D6CEC0] truncate">{op.name}</span>
                    <span className="font-mono-tabular text-[10px] text-[#E6BC64] shrink-0">
                      {op.games}g · {op.wWins}/{op.draws}/{op.bWins}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Best Performances */}
          {stats.bestGames.length > 0 && (
            <div className="rounded-lg bg-[#1C1A16] border border-white/8 p-3 space-y-1.5">
              <div className="text-xs font-semibold text-[#F2EDE4]">Best Performances</div>
              {stats.bestGames.map((bg) => (
                <button
                  key={bg.id}
                  type="button"
                  onClick={() => onLoadSavedGame(bg.game)}
                  className="w-full flex items-center justify-between gap-2 text-[11px] px-2 py-1.5 rounded bg-[#141310] hover:bg-[#26221C] cursor-pointer text-left"
                >
                  <span className="text-[#F2EDE4] truncate">{bg.title}</span>
                  <span className="font-mono-tabular text-emerald-400 font-semibold shrink-0">
                    {bg.side} {Math.round(bg.bestAcc)}%
                  </span>
                </button>
              ))}
            </div>
          )}

          {/* Common Mistakes */}
          {stats.commonMistakes.length > 0 && (
            <div className="rounded-lg bg-[#1C1A16] border border-amber-500/25 p-3 space-y-1.5">
              <div className="text-xs font-semibold text-[#E6BC64]">Common Weaknesses</div>
              {stats.commonMistakes.map((m) => (
                <div key={m.theme} className="flex items-center justify-between text-[11px]">
                  <span className="text-[#D6CEC0] capitalize">{m.theme}</span>
                  <span className="font-mono-tabular text-amber-300">
                    {m.solved}/{m.attempts} ({m.rate}%)
                  </span>
                </div>
              ))}
            </div>
          )}

          {/* Puzzle Theme Mastery */}
          <div className="rounded-lg bg-[#1C1A16] border border-white/8 p-3 space-y-2">
            <div className="text-xs font-semibold text-[#F2EDE4]">Puzzle Theme Mastery</div>
            {stats.themeRows.length === 0 ? (
              <p className="text-[11px] text-[#9E9689]">Solve puzzles to track your tactical accuracy by theme.</p>
            ) : (
              <div className="space-y-1.5">
                {stats.themeRows.map((row) => (
                  <div key={row.theme} className="space-y-0.5">
                    <div className="flex items-center justify-between text-[11px]">
                      <span className="text-[#D6CEC0] capitalize">{row.theme}</span>
                      <span className="font-mono-tabular text-[#D4A84F]">
                        {row.solved}/{row.attempts} ({row.rate}%)
                      </span>
                    </div>
                    <div className="h-1.5 rounded-full bg-[#141310] overflow-hidden">
                      <div
                        className="h-full bg-[#D4A84F] rounded-full transition-all"
                        style={{ width: `${row.rate}%` }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
