import React, { useEffect, useMemo, useState } from 'react';
import { BookOpen, Globe, Loader2, Play, Search, Star, X } from 'lucide-react';
import { OPENING_GROUPS, OPENINGS_CATALOG } from '../data/openings';
import type { OpeningCategory, OpeningVariation } from '../types/chess';
import { loadFavoriteOpenings, saveFavoriteOpenings } from '../utils/storage';

interface ExplorerMoveStat {
  uci: string;
  san: string;
  white: number;
  draws: number;
  black: number;
  averageRating: number;
}

interface ExplorerResponse {
  source: 'masters' | 'lichess';
  fen: string;
  white: number;
  draws: number;
  black: number;
  opening: { eco: string; name: string } | null;
  moves: ExplorerMoveStat[];
}

interface OpeningExplorerProps {
  currentFen?: string;
  currentOpening: OpeningVariation | null;
  onPlayOpening: (moves: string[], upToPly?: number) => void;
  onPlayUciMove?: (uci: string) => void;
}

const CATEGORIES: OpeningCategory[] = ['All', '1. e4', '1. d4', 'Gambits', 'Defences'];

function formatMovesLine(moves: string[]): string {
  const parts: string[] = [];
  for (let i = 0; i < moves.length; i += 2) {
    const num = Math.floor(i / 2) + 1;
    const white = moves[i];
    const black = moves[i + 1];
    parts.push(black ? `${num}. ${white} ${black}` : `${num}. ${white}`);
  }
  return parts.join(' ');
}

function formatCompactCount(n: number): string {
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1)}M`;
  if (n >= 1_000) return `${(n / 1_000).toFixed(n >= 100_000 ? 0 : 1)}k`;
  return String(n);
}

const clientExplorerCache = new Map<string, ExplorerResponse>();

export const OpeningExplorer: React.FC<OpeningExplorerProps> = ({
  currentFen = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1',
  currentOpening,
  onPlayOpening,
  onPlayUciMove,
}) => {
  const [subView, setSubView] = useState<'stats' | 'catalog' | 'saved'>('stats');
  const [dbSource, setDbSource] = useState<'masters' | 'lichess'>('masters');
  const [liveData, setLiveData] = useState<ExplorerResponse | null>(null);
  const [liveLoading, setLiveLoading] = useState(false);
  const [liveError, setLiveError] = useState<string | null>(null);
  const [favoriteIds, setFavoriteIds] = useState<string[]>(() => loadFavoriteOpenings());

  const [query, setQuery] = useState('');
  const [category, setCategory] = useState<OpeningCategory>('All');
  const [selectedGroup, setSelectedGroup] = useState<string>('All');
  const [expandedId, setExpandedId] = useState<string | null>(null);

  useEffect(() => {
    saveFavoriteOpenings(favoriteIds);
  }, [favoriteIds]);

  const toggleFavorite = (id: string) => {
    setFavoriteIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  // Real live opening statistics fetched via cached server proxy (Lichess Masters / Club DB)
  useEffect(() => {
    if (subView !== 'stats') return;
    const key = `${dbSource}|${currentFen}`;
    const cached = clientExplorerCache.get(key);
    if (cached) {
      setLiveData(cached);
      setLiveError(null);
      setLiveLoading(false);
      return;
    }

    const controller = new AbortController();
    setLiveLoading(true);
    setLiveError(null);

    const timer = window.setTimeout(() => {
      fetch(
        `/api/opening-explorer?source=${dbSource}&fen=${encodeURIComponent(currentFen)}`,
        { signal: controller.signal }
      )
        .then(async (res) => {
          const json = await res.json().catch(() => ({}));
          if (!res.ok) {
            throw new Error(json?.error || 'Live opening database unavailable.');
          }
          const parsed = json as ExplorerResponse;
          clientExplorerCache.set(key, parsed);
          setLiveData(parsed);
          setLiveLoading(false);
        })
        .catch((err) => {
          if (controller.signal.aborted) return;
          setLiveData(null);
          setLiveError(
            err instanceof Error
              ? err.message
              : 'Live opening database unavailable offline.'
          );
          setLiveLoading(false);
        });
    }, 180);

    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [currentFen, dbSource, subView]);

  const totalDbGames = liveData ? liveData.white + liveData.draws + liveData.black : 0;

  // Detect transpositions from verified local catalog matching the exact position piece placement
  const transpositions = useMemo(() => {
    const posKey = currentFen.split(' ').slice(0, 4).join(' ');
    return OPENINGS_CATALOG.filter((op) => {
      if (!op.finalFen) return false;
      return op.finalFen.split(' ').slice(0, 4).join(' ') === posKey && op.id !== currentOpening?.id;
    }).slice(0, 4);
  }, [currentFen, currentOpening?.id]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return OPENINGS_CATALOG.filter((op) => {
      if (subView === 'saved' && !favoriteIds.includes(op.id)) return false;
      if (category !== 'All' && op.category !== category) return false;
      if (selectedGroup !== 'All' && op.openingGroup !== selectedGroup) return false;
      if (!q) return true;
      return (
        op.name.toLowerCase().includes(q) ||
        op.openingGroup.toLowerCase().includes(q) ||
        op.eco.toLowerCase().includes(q) ||
        op.description.toLowerCase().includes(q) ||
        op.moves.join(' ').toLowerCase().includes(q)
      );
    });
  }, [query, category, selectedGroup, subView, favoriteIds]);

  return (
    <div className="flex flex-col gap-3">
      {/* Sub-navigation: Live Stats | Catalog | Saved Repertoire */}
      <div className="grid grid-cols-3 gap-1 p-0.5 rounded-lg bg-[#141310] border border-white/10">
        {(
          [
            ['stats', 'Live Stats', Globe],
            ['catalog', 'Openings', BookOpen],
            ['saved', `Saved (${favoriteIds.length})`, Star],
          ] as const
        ).map(([id, label, Icon]) => (
          <button
            key={id}
            type="button"
            onClick={() => setSubView(id)}
            className={`py-1.5 px-2 rounded-md text-[11px] font-semibold inline-flex items-center justify-center gap-1 cursor-pointer transition-colors whitespace-nowrap ${
              subView === id
                ? 'bg-[#D4A84F] text-[#15120D]'
                : 'text-[#9E9689] hover:text-[#F2EDE4]'
            }`}
          >
            <Icon className="w-3 h-3 shrink-0" />
            <span>{label}</span>
          </button>
        ))}
      </div>

      {/* Current Detected Opening Banner */}
      {(currentOpening || liveData?.opening) && (
        <div className="rounded-lg bg-[#25211A] border border-[#D4A84F]/35 px-3.5 py-2.5">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <BookOpen className="w-3.5 h-3.5 text-[#D4A84F] shrink-0" />
              <span className="text-xs font-semibold text-[#F2EDE4] truncate">
                {currentOpening?.name || liveData?.opening?.name}
              </span>
            </div>
            <div className="flex items-center gap-1.5 shrink-0">
              <span className="font-mono-tabular text-[11px] font-bold text-[#D4A84F]">
                {currentOpening?.eco || liveData?.opening?.eco}
              </span>
              {currentOpening && (
                <button
                  type="button"
                  onClick={() => toggleFavorite(currentOpening.id)}
                  className="text-[#D4A84F] hover:text-[#F2C94C] cursor-pointer"
                  title="Save opening to repertoire"
                  aria-label="Save opening to repertoire"
                >
                  <Star
                    className="w-3.5 h-3.5"
                    fill={favoriteIds.includes(currentOpening.id) ? 'currentColor' : 'none'}
                  />
                </button>
              )}
            </div>
          </div>
          {currentOpening && (
            <p className="mt-1 text-[11px] text-[#B8AFA0] leading-relaxed">
              {currentOpening.description}
            </p>
          )}
          {transpositions.length > 0 && (
            <div className="mt-1.5 pt-1.5 border-t border-white/10 text-[10px] text-[#D4A84F]">
              Transposes to:{' '}
              <span className="text-[#E6DFD3]">
                {transpositions.map((t) => `${t.eco} ${t.name}`).join(' · ')}
              </span>
            </div>
          )}
        </div>
      )}

      {/* LIVE STATS VIEW (Chess.com / Lichess W-D-L Horizontal Bars) */}
      {subView === 'stats' && (
        <div className="space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <div className="inline-flex items-center p-0.5 rounded-md bg-[#141310] border border-white/8">
              <button
                type="button"
                onClick={() => setDbSource('masters')}
                className={`px-2.5 py-1 rounded text-[10px] font-semibold cursor-pointer ${
                  dbSource === 'masters'
                    ? 'bg-[#2C271E] text-[#E6BC64]'
                    : 'text-[#968E80] hover:text-[#F2EDE4]'
                }`}
              >
                Masters DB
              </button>
              <button
                type="button"
                onClick={() => setDbSource('lichess')}
                className={`px-2.5 py-1 rounded text-[10px] font-semibold cursor-pointer ${
                  dbSource === 'lichess'
                    ? 'bg-[#2C271E] text-[#E6BC64]'
                    : 'text-[#968E80] hover:text-[#F2EDE4]'
                }`}
              >
                Club 1600–2500
              </button>
            </div>
            {totalDbGames > 0 && (
              <span className="font-mono-tabular text-[10px] text-[#9E9689]">
                {formatCompactCount(totalDbGames)} games
              </span>
            )}
          </div>

          {liveLoading && (
            <div className="rounded-lg bg-[#181612] border border-white/8 p-4 flex items-center justify-center gap-2 text-xs text-[#B8AFA0]">
              <Loader2 className="w-3.5 h-3.5 animate-spin text-[#D4A84F]" />
              <span>Loading real game statistics…</span>
            </div>
          )}

          {!liveLoading && liveError && (
            <div className="rounded-lg bg-[#1C1A16] border border-amber-500/25 p-3 space-y-2 text-[11px] text-[#D8C7A2]">
              <p>{liveError}</p>
              <button
                type="button"
                onClick={() => setSubView('catalog')}
                className="px-2.5 py-1 rounded bg-[#2D281F] hover:bg-[#3A3327] text-[#E6BC64] font-semibold cursor-pointer"
              >
                Browse Local Theory ({OPENINGS_CATALOG.length} lines)
              </button>
            </div>
          )}

          {!liveLoading && !liveError && liveData && (
            <div className="rounded-xl bg-[#14120F] border border-white/10 overflow-hidden">
              <div className="grid grid-cols-[56px_54px_1fr] px-3 py-1.5 text-[10px] uppercase tracking-wider text-[#8E8577] border-b border-white/8">
                <span>Move</span>
                <span className="text-right pr-2">Games</span>
                <span className="text-right">White / Draw / Black</span>
              </div>

              {liveData.moves.length === 0 ? (
                <div className="p-4 text-center text-xs text-[#9E9689]">
                  No master games found in this position (out of database theory).
                </div>
              ) : (
                <div className="divide-y divide-white/5 max-h-[340px] overflow-y-auto">
                  {liveData.moves.map((m) => {
                    const tot = Math.max(1, m.white + m.draws + m.black);
                    const wPct = Math.round((m.white / tot) * 100);
                    const dPct = Math.round((m.draws / tot) * 100);
                    const bPct = Math.max(0, 100 - wPct - dPct);
                    const popPct = totalDbGames > 0 ? Math.round((tot / totalDbGames) * 100) : 0;

                    return (
                      <button
                        key={m.uci}
                        type="button"
                        onClick={() => onPlayUciMove?.(m.uci)}
                        className="w-full grid grid-cols-[56px_54px_1fr] items-center px-3 py-2 hover:bg-white/[0.04] transition-colors cursor-pointer text-left"
                        title={`Play ${m.san} (${tot.toLocaleString()} real games, avg rating ${m.averageRating || '—'})`}
                      >
                        <div className="flex flex-col">
                          <span className="font-mono-tabular text-xs font-bold text-[#F2EDE4]">
                            {m.san}
                          </span>
                          <span className="font-mono-tabular text-[9px] text-[#8E8577]">
                            {popPct}%
                          </span>
                        </div>

                        <div className="text-right pr-2 font-mono-tabular text-[11px] text-[#B8AFA0]">
                          {formatCompactCount(tot)}
                        </div>

                        {/* Horizontal W / D / B Stacked Percentage Bar */}
                        <div className="flex items-center h-5 rounded overflow-hidden border border-white/10 text-[9.5px] font-mono-tabular font-bold leading-none">
                          {wPct > 0 && (
                            <div
                              className="h-full bg-[#EFE7D6] text-[#171511] flex items-center justify-center overflow-hidden"
                              style={{ width: `${wPct}%` }}
                            >
                              {wPct >= 14 ? `${wPct}%` : ''}
                            </div>
                          )}
                          {dPct > 0 && (
                            <div
                              className="h-full bg-[#6B665D] text-[#F4EFE4] flex items-center justify-center overflow-hidden"
                              style={{ width: `${dPct}%` }}
                            >
                              {dPct >= 14 ? `${dPct}%` : ''}
                            </div>
                          )}
                          {bPct > 0 && (
                            <div
                              className="h-full bg-[#24211D] text-[#DFD7C8] flex items-center justify-center overflow-hidden"
                              style={{ width: `${bPct}%` }}
                            >
                              {bPct >= 14 ? `${bPct}%` : ''}
                            </div>
                          )}
                        </div>
                      </button>
                    );
                  })}
                </div>
              )}

              <div className="px-3 py-1.5 border-t border-white/6 bg-[#0F0E0B] text-[9.5px] text-[#8E8577] flex items-center justify-between">
                <span>Source: Lichess {dbSource === 'masters' ? 'Masters' : '1600–2500'} DB</span>
                <span>Click any move to play</span>
              </div>
            </div>
          )}
        </div>
      )}

      {/* CATALOG / SAVED REPERTOIRE VIEW */}
      {(subView === 'catalog' || subView === 'saved') && (
        <>
          {/* Search Bar */}
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-[#8E8577] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search opening, ECO, or moves…"
              className="w-full pl-8 pr-8 py-2 rounded-lg bg-[#141310] border border-white/10 focus:border-[#D4A84F]/60 focus:outline-none text-xs text-[#F2EDE4] placeholder:text-[#787063]"
            />
            {query && (
              <button
                type="button"
                onClick={() => setQuery('')}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#8E8577] hover:text-[#F2EDE4] cursor-pointer"
                aria-label="Clear search"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          {/* Category Filter + Opening Group Select */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-1 p-0.5 rounded-md bg-[#141310] border border-white/8 overflow-x-auto no-scrollbar">
              {CATEGORIES.map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setCategory(cat)}
                  className={`px-2 py-1 text-[11px] font-medium rounded transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                    category === cat
                      ? 'bg-[#2D2922] text-[#D4A84F]'
                      : 'text-[#968E80] hover:text-[#F2EDE4]'
                  }`}
                >
                  {cat}
                </button>
              ))}
            </div>

            <select
              value={selectedGroup}
              onChange={(e) => setSelectedGroup(e.target.value)}
              aria-label="Filter by opening family"
              className="px-2.5 py-1.5 rounded-md bg-[#141310] border border-white/10 text-[11px] text-[#E6DFD3] focus:outline-none focus:border-[#D4A84F]/60 cursor-pointer"
            >
              <option value="All">All {OPENING_GROUPS.length} Openings</option>
              {OPENING_GROUPS.map((grp) => (
                <option key={grp} value={grp}>
                  {grp}
                </option>
              ))}
            </select>
          </div>

          {/* Variations List */}
          <div className="flex flex-col gap-2 max-h-[380px] overflow-y-auto pr-0.5">
            {filtered.length === 0 ? (
              <div className="rounded-lg bg-[#1C1A16] border border-white/8 p-4 text-center text-xs text-[#A89F91]">
                {subView === 'saved'
                  ? 'No saved openings yet. Star any opening variation to build your personal repertoire.'
                  : 'No openings match your search. Try clearing the filter.'}
              </div>
            ) : (
              filtered.map((op) => {
                const isExpanded = expandedId === op.id;
                const isCurrent = currentOpening?.id === op.id;
                const isFav = favoriteIds.includes(op.id);

                return (
                  <div
                    key={op.id}
                    className={`rounded-lg border transition-colors ${
                      isCurrent
                        ? 'bg-[#252119] border-[#D4A84F]/50'
                        : 'bg-[#1C1A16] border-white/8 hover:border-white/15'
                    }`}
                  >
                    <div className="p-3">
                      <div className="flex items-start justify-between gap-2">
                        <button
                          type="button"
                          onClick={() => setExpandedId(isExpanded ? null : op.id)}
                          className="text-left min-w-0 flex-1 cursor-pointer"
                        >
                          <div className="flex items-center gap-2 text-[11px] text-[#A89F91] mb-0.5">
                            <span className="font-mono-tabular text-[#D4A84F]">{op.eco}</span>
                            <span aria-hidden="true">·</span>
                            <span>{op.openingGroup}</span>
                            <span aria-hidden="true">·</span>
                            <span>{op.moves.length} plies</span>
                          </div>
                          <div className="text-xs font-semibold text-[#F2EDE4] leading-snug">
                            {op.name}
                          </div>
                        </button>

                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            onClick={() => toggleFavorite(op.id)}
                            className={`p-1.5 rounded border cursor-pointer ${
                              isFav
                                ? 'bg-[#D4A84F]/15 border-[#D4A84F]/60 text-[#F2C94C]'
                                : 'bg-[#141310] border-white/10 text-[#8E8577] hover:text-[#F2EDE4]'
                            }`}
                            aria-label={`Bookmark ${op.name}`}
                          >
                            <Star className="w-3 h-3" fill={isFav ? 'currentColor' : 'none'} />
                          </button>
                          <button
                            type="button"
                            onClick={() => onPlayOpening(op.moves)}
                            className="flex items-center gap-1 px-2.5 py-1.5 rounded-md bg-[#D4A84F] hover:bg-[#E0B760] text-[#161512] text-[11px] font-semibold transition-colors cursor-pointer whitespace-nowrap"
                          >
                            <Play className="w-3 h-3 fill-current" />
                            <span>Play</span>
                          </button>
                        </div>
                      </div>

                      <div className="mt-2 font-mono-tabular text-[11px] text-[#B8AFA0] leading-relaxed">
                        {formatMovesLine(op.moves)}
                      </div>

                      {isExpanded && (
                        <div className="mt-2.5 pt-2.5 border-t border-white/8 space-y-2">
                          <p className="text-xs text-[#D6CEC0] leading-relaxed">{op.description}</p>
                          <ul className="space-y-1">
                            {op.keyIdeas.map((idea, idx) => (
                              <li key={idx} className="text-[11px] text-[#A89F91] flex gap-1.5">
                                <span className="text-[#D4A84F]">•</span>
                                <span>{idea}</span>
                              </li>
                            ))}
                          </ul>
                          <div className="flex flex-wrap gap-1 pt-1">
                            {op.moves.map((san, idx) => (
                              <button
                                key={`${op.id}-m-${idx}`}
                                type="button"
                                onClick={() => onPlayOpening(op.moves, idx + 1)}
                                className="px-1.5 py-0.5 rounded bg-[#27241E] hover:bg-[#D4A84F] text-[#E6DFD3] hover:text-[#161512] font-mono-tabular text-[11px] transition-colors cursor-pointer"
                                title={`Jump to move ${Math.floor(idx / 2) + 1}${idx % 2 === 0 ? '.' : '...'} ${san}`}
                              >
                                {idx % 2 === 0 ? `${Math.floor(idx / 2) + 1}. ` : ''}
                                {san}
                              </button>
                            ))}
                          </div>
                        </div>
                      )}
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </>
      )}
    </div>
  );
};
