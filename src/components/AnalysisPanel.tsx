import React, { useMemo, useState } from 'react';
import { Bot, Eye, EyeOff, Pause, Play, Shield, SlidersHorizontal, Swords, MessageSquare, Trash2, User } from 'lucide-react';
import type {
  AppSettings,
  BotPlayingStyle,
  BotThinkingStats,
  EngineLine,
  EngineSearchStatus,
  MoveRecord,
  OpponentEvalMode,
  PerformanceMode,
  PieceColor,
  SideAnalysis,
} from '../types/chess';
import { formatEvalScore } from '../utils/chessHelpers';
import { BOT_STYLES, getBotStyleMeta } from '../utils/botSelector';
import { HUMAN_LEVELS, rankHumanEngineLines, type HumanLevelId, type HumanMoveChoice } from '../utils/humanMoveSelector';
import { scoreToWinPercent } from '../utils/gameReview';
import { generateTacticalInsight } from '../utils/tacticalInsight';
import { AICoachPanel } from './AICoachPanel';
import { BotStyleIcon } from './BotStyleIcon';

interface AnalysisPanelProps {
  engineName: string;
  engineError: string | null;
  sideToMove: PieceColor;
  activeAnalysis: SideAnalysis;
  opponentAnalysis: SideAnalysis;
  moveHistory: MoveRecord[];
  openingLabel: string;
  settings: AppSettings;
  onUpdateSettings: (patch: Partial<AppSettings>) => void;
  onPlayUciSequence: (uciMoves: string[], flipTurnFirst?: boolean) => void;
  onPlayHumanMove?: () => void;
  humanSuggestion?: HumanMoveChoice | null;
  humanLevel: HumanLevelId;
  onChangeHumanLevel: (level: HumanLevelId) => void;
  humanBotEnabled: boolean;
  onToggleHumanBot: (enabled: boolean) => void;
  onPreviewCandidate?: (fenAfter: string, uciSequence: string[], label: string) => void;
  previewLabel?: string | null;
  onClearPreview?: () => void;
  onClearHash?: () => void;
  onOpenSettings: () => void;
  pendingCoachQuestion?: string | null;
  onClearPendingCoachQuestion?: () => void;
  botThinkingStats?: BotThinkingStats | null;
  isPowerSaverActive?: boolean;
  performanceMode?: PerformanceMode;
  lastMoveSummary?: string;
  onOpenNewGame?: () => void;
}

export const ELO_PRESETS = [
  { elo: 800, name: '800 Beginner', skill: 0 },
  { elo: 1000, name: '1000 Casual', skill: 2 },
  { elo: 1200, name: '1200 Intermediate', skill: 4 },
  { elo: 1400, name: '1400 Club Player', skill: 6 },
  { elo: 1600, name: '1600 Advanced', skill: 9 },
  { elo: 1800, name: '1800 Strong Club', skill: 11 },
  { elo: 2000, name: '2000 Expert', skill: 13 },
  { elo: 2200, name: '2200 Candidate Master', skill: 15 },
  { elo: 2400, name: '2400 IM', skill: 17 },
  { elo: 2600, name: '2600 GM', skill: 19 },
  { elo: 2800, name: '2800 Super GM', skill: 20 },
  { elo: 3000, name: '3000 Elite', skill: 20 },
  { elo: 3200, name: '3200 Full Strength', skill: 20 },
];

function formatNps(nps: number): string {
  if (!nps) return '—';
  if (nps >= 1_000_000) return `${(nps / 1_000_000).toFixed(2)} MN/s`;
  if (nps >= 1_000) return `${Math.round(nps / 1_000)} kN/s`;
  return `${nps} N/s`;
}

function formatNodes(nodes: number): string {
  if (!nodes) return '—';
  if (nodes >= 1_000_000) return `${(nodes / 1_000_000).toFixed(1)}M`;
  if (nodes >= 1_000) return `${Math.round(nodes / 1_000)}k`;
  return `${nodes}`;
}

function formatStatusLabel(status: EngineSearchStatus, isSearching: boolean): string {
  if (isSearching || status === 'searching') return 'Searching';
  switch (status) {
    case 'completed':
      return 'Completed';
    case 'interrupted':
      return 'Interrupted';
    case 'timed_out':
      return 'Timed out';
    case 'error':
      return 'Error';
    default:
      return 'Ready';
  }
}

function statusBadgeClass(status: EngineSearchStatus, isSearching: boolean): string {
  if (isSearching || status === 'searching') return 'text-[#D4A84F]';
  switch (status) {
    case 'completed':
      return 'text-emerald-400';
    case 'interrupted':
    case 'timed_out':
      return 'text-amber-400';
    case 'error':
      return 'text-red-400';
    default:
      return 'text-[#A89F91]';
  }
}

function LineBlock({
  title,
  badgeText,
  analysis,
  isPrimaryTurn,
  opponentMode,
  showWdl,
  onPlaySequence,
  onPreviewCandidate,
  previewLabel,
  onClearPreview,
}: {
  title: string;
  badgeText: string;
  analysis: SideAnalysis;
  isPrimaryTurn: boolean;
  opponentMode: OpponentEvalMode;
  showWdl: boolean;
  onPlaySequence: (uciMoves: string[], flipTurnFirst?: boolean) => void;
  onPreviewCandidate?: (fenAfter: string, uciSequence: string[], label: string) => void;
  previewLabel?: string | null;
  onClearPreview?: () => void;
}) {
  const topLines = analysis.lines.slice(0, 3);

  return (
    <div className="rounded-xl bg-[#14120F] border border-white/10 overflow-hidden shadow-[0_6px_18px_rgba(0,0,0,0.25)]">
      <div className="flex items-center justify-between gap-2 px-3.5 py-2.5 border-b border-white/8 bg-[#191713]">
        <div className="flex items-center gap-2 min-w-0">
          <span
            className={`w-3.5 h-3.5 rounded-sm border shrink-0 ${
              analysis.color === 'w'
                ? 'bg-[#FAF4E6] border-[#241C16]'
                : 'bg-[#241F1C] border-[#9A8E7A]'
            }`}
            aria-hidden="true"
          />
          <h3 className="text-xs font-semibold text-[#F2EDE4] truncate">{title}</h3>
        </div>
        <div className="flex items-center gap-1.5 text-[11px] text-[#A89F91] font-mono-tabular shrink-0">
          <span>{badgeText}</span>
          <span aria-hidden="true">·</span>
          <span>d{analysis.depth || 0}</span>
          {analysis.seldepth > 0 && (
            <span className="text-[#8E8577]">/sd{analysis.seldepth}</span>
          )}
        </div>
      </div>

      {analysis.unavailableReason ? (
        <div className="px-3.5 py-3 text-xs text-[#A89F91]">{analysis.unavailableReason}</div>
      ) : topLines.length === 0 ? (
        <div className="px-3.5 py-3 text-xs text-[#A89F91]">
          {analysis.isSearching ? 'Calculating top 3 variations…' : 'Engine paused or no moves available.'}
        </div>
      ) : (
        <div className="divide-y divide-white/6">
          {topLines.map((line: EngineLine) => {
            const evalText = formatEvalScore(line.scoreType, line.scoreWhite);
            const favorsWhite = line.scoreWhite >= 0;
            const flipNeeded = !isPrimaryTurn && opponentMode === 'threats';
            const firstPv = line.pvMoves[0];
            const isPreviewingThis = Boolean(previewLabel && firstPv && previewLabel === `${line.bestMoveSan} (#${line.multipv})`);

            return (
              <div
                key={line.multipv}
                className="px-3.5 py-2.5 hover:bg-white/[0.03] transition-colors"
              >
                <div className="flex items-center justify-between gap-2 mb-1.5">
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="font-mono-tabular text-[11px] text-[#8E8577] w-4 shrink-0">
                      #{line.multipv}
                    </span>
                    <button
                      type="button"
                      onClick={() => onPlaySequence([line.bestMoveUci], flipNeeded)}
                      className="px-2 py-0.5 rounded bg-[#2D2922] hover:bg-[#D4A84F] text-[#F2EDE4] hover:text-[#161512] font-mono-tabular text-xs font-semibold border border-white/10 hover:border-[#D4A84F] transition-colors cursor-pointer whitespace-nowrap shrink-0"
                    >
                      {line.bestMoveSan}
                    </button>
                    {isPrimaryTurn && onPreviewCandidate && firstPv?.fenAfter && (
                      <button
                        type="button"
                        onClick={() => {
                          if (isPreviewingThis) {
                            onClearPreview?.();
                          } else {
                            onPreviewCandidate(
                              firstPv.fenAfter,
                              [line.bestMoveUci],
                              `${line.bestMoveSan} (#${line.multipv})`
                            );
                          }
                        }}
                        className={`p-1 rounded border text-[10px] transition-colors cursor-pointer shrink-0 ${
                          isPreviewingThis
                            ? 'bg-[#D4A84F]/25 border-[#D4A84F] text-[#D4A84F]'
                            : 'bg-[#141310] border-white/10 text-[#9E9689] hover:text-[#F2EDE4] hover:border-white/25'
                        }`}
                        title={isPreviewingThis ? 'Exit preview' : `Preview ${line.bestMoveSan} on board`}
                        aria-label={`Preview ${line.bestMoveSan}`}
                      >
                        <Eye className="w-3 h-3" />
                      </button>
                    )}
                    {line.styleNote && typeof line.humanLikelihood !== 'number' && (
                      <span className="text-[10px] font-medium text-[#E6BC64] truncate">
                        {line.styleNote}
                      </span>
                    )}
                    {showWdl && line.wdl && typeof line.humanLikelihood !== 'number' && !line.styleNote && (
                      <span className="font-mono-tabular text-[10px] text-[#8E8577] truncate">
                        W {(line.wdl[0] / 10).toFixed(0)} · D {(line.wdl[1] / 10).toFixed(0)} · L{' '}
                        {(line.wdl[2] / 10).toFixed(0)}
                      </span>
                    )}
                    {typeof line.humanLikelihood === 'number' && (
                      <span className="font-mono-tabular text-[10px] font-semibold text-[#E6BC64] truncate">
                        {line.humanLikelihood}%{line.humanNote ? ` · ${line.humanNote}` : ''}
                      </span>
                    )}
                  </div>
                  <span
                    className={`font-mono-tabular text-xs font-semibold px-1.5 py-0.5 rounded shrink-0 ${
                      favorsWhite
                        ? 'bg-[#EFE7D6] text-[#161512]'
                        : 'bg-[#2E2A24] text-[#E6DFD3] border border-white/10'
                    }`}
                  >
                    {evalText}
                  </span>
                </div>

                <div className="flex flex-wrap items-center gap-x-1 gap-y-0.5 pl-6">
                  {line.pvMoves.slice(0, 9).map((pvMove, idx) => (
                    <button
                      key={`${line.multipv}-${idx}-${pvMove.uci}`}
                      type="button"
                      onClick={() =>
                        onPlaySequence(
                          line.pvMoves.slice(0, idx + 1).map((m) => m.uci),
                          flipNeeded
                        )
                      }
                      className={`font-mono-tabular text-[11px] px-1 py-0.5 rounded transition-colors cursor-pointer ${
                        idx === 0
                          ? 'text-[#D4A84F] font-semibold hover:bg-[#D4A84F]/15'
                          : 'text-[#B8AFA0] hover:text-[#F2EDE4] hover:bg-white/8'
                      }`}
                      title={`Play continuation through ${pvMove.san}`}
                    >
                      {pvMove.san}
                    </button>
                  ))}
                  {line.pvUci.length > 9 && (
                    <span className="text-[11px] text-[#787063] font-mono-tabular">…</span>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

export const AnalysisPanel: React.FC<AnalysisPanelProps> = React.memo(({
  engineName,
  engineError,
  sideToMove,
  activeAnalysis,
  opponentAnalysis,
  moveHistory,
  openingLabel,
  settings,
  onUpdateSettings,
  onPlayUciSequence,
  onPlayHumanMove,
  humanSuggestion,
  humanLevel,
  onChangeHumanLevel,
  humanBotEnabled,
  onToggleHumanBot,
  onPreviewCandidate,
  previewLabel,
  onClearPreview,
  onClearHash,
  onOpenSettings,
  pendingCoachQuestion,
  onClearPendingCoachQuestion,
  botThinkingStats,
  isPowerSaverActive = false,
  performanceMode = 'balanced',
  lastMoveSummary,
  onOpenNewGame,
}) => {
  const [showCoach, setShowCoach] = useState(false);
  const [showAdvancedCharts, setShowAdvancedCharts] = useState(false);

  React.useEffect(() => {
    if (pendingCoachQuestion) setShowCoach(true);
  }, [pendingCoachQuestion]);

  const whiteAnalysis = sideToMove === 'w' ? activeAnalysis : opponentAnalysis;
  const blackAnalysis = sideToMove === 'b' ? activeAnalysis : opponentAnalysis;
  const opponentSubtitle = settings.opponentEvalMode === 'responses' ? 'Reply to #1' : 'If Their Turn';

  const topLine = activeAnalysis.lines[0];
  const topMoveKey = topLine?.bestMoveUci ?? '';
  const topScoreType = topLine?.scoreType ?? 'cp';
  const tacticalInsight = useMemo(
    () => generateTacticalInsight(activeAnalysis.fen, activeAnalysis.lines, moveHistory.length),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [activeAnalysis.fen, topMoveKey, topScoreType, activeAnalysis.isSearching, moveHistory.length]
  );

  const positional = tacticalInsight?.positional;
  const activeBotStyleMeta = getBotStyleMeta(settings.botStyle);
  const engineStyle: BotPlayingStyle = settings.engineStyle ?? 'universal';
  const activeEngineStyleMeta = getBotStyleMeta(engineStyle);
  const engineEloLimit = settings.engineEloLimit ?? 0;

  // Maia-style dual Human vs Engine comparison (uses real Stockfish MultiPV lines only)
  const dualComparison = useMemo(() => {
    const rawLines = activeAnalysis.lines;
    if (!rawLines || rawLines.length === 0) return null;
    const top = rawLines[0];
    const whiteWinPct = scoreToWinPercent(top.scoreType, top.scoreWhite);
    const evalLabel = formatEvalScore(top.scoreType, top.scoreWhite);
    const engineMoves = rawLines.slice(0, 4).map((l) => ({
      uci: l.bestMoveUci,
      san: l.bestMoveSan,
      evalText: formatEvalScore(l.scoreType, l.scoreWhite),
      scoreWhite: l.scoreWhite,
      scoreType: l.scoreType,
    }));
    const humanRanked = rankHumanEngineLines({
      fen: activeAnalysis.fen,
      sanHistory: moveHistory.map((m) => m.san),
      candidates: rawLines,
      level: humanLevel,
    });
    const humanMoves = humanRanked.slice(0, 4).map((l) => ({
      uci: l.bestMoveUci,
      san: l.bestMoveSan,
      prob: typeof l.humanLikelihood === 'number' ? l.humanLikelihood : 0,
      lossCp:
        top.scoreType === 'cp' && l.scoreType === 'cp'
          ? Math.max(0, sideToMove === 'w' ? top.scoreWhite - l.scoreWhite : l.scoreWhite - top.scoreWhite)
          : 0,
    }));
    const probTotal = humanMoves.reduce((sum, m) => sum + Math.max(0, m.prob), 0) || 1;
    let bestShare = 0;
    let mehShare = 0;
    let blunderShare = 0;
    for (const m of humanMoves) {
      const share = (Math.max(0, m.prob) / probTotal) * 100;
      if (m.lossCp <= 25) bestShare += share;
      else if (m.lossCp <= 120) mehShare += share;
      else blunderShare += share;
    }
    return {
      whiteWinPct,
      evalLabel,
      engineMoves,
      humanMoves,
      bestShare: Math.round(bestShare),
      mehShare: Math.round(mehShare),
      blunderShare: Math.round(blunderShare),
    };
  }, [activeAnalysis.fen, activeAnalysis.lines, sideToMove, humanLevel, moveHistory]);

  // Lazy-computed Maia-style Move Map & Moves-by-Rating (only runs when user opens the drawer!)
  const advancedMaiaCharts = useMemo(() => {
    if (!showAdvancedCharts || !activeAnalysis.lines.length) return null;
    const rawLines = activeAnalysis.lines.slice(0, 4);
    const top = rawLines[0];
    const sanHist = moveHistory.map((m) => m.san);
    const levels: HumanLevelId[] = ['casual', 'club', 'master', 'gm'];
    const levelLabels = ['1000', '1500', '2100', '2600'];
    const byLevel = levels.map((lvl) =>
      rankHumanEngineLines({
        fen: activeAnalysis.fen,
        sanHistory: sanHist,
        candidates: rawLines,
        level: lvl,
      })
    );
    const palette = ['#E6BC64', '#D97B48', '#7BC436', '#6BAED6'];
    const ratingSeries = rawLines.map((l, idx) => ({
      uci: l.bestMoveUci,
      san: l.bestMoveSan,
      color: palette[idx % palette.length],
      probs: byLevel.map((list) => {
        const hit = list.find((c) => c.bestMoveUci === l.bestMoveUci);
        return typeof hit?.humanLikelihood === 'number' ? hit.humanLikelihood : 0;
      }),
    }));
    const currentRanked = byLevel[levels.indexOf(humanLevel)] ?? byLevel[1];
    const scatter = rawLines.map((l, idx) => {
      const lossPawns =
        top.scoreType === 'cp' && l.scoreType === 'cp'
          ? Math.max(0, (sideToMove === 'w' ? top.scoreWhite - l.scoreWhite : l.scoreWhite - top.scoreWhite) / 100)
          : 0;
      const hit = currentRanked.find((c) => c.bestMoveUci === l.bestMoveUci);
      return {
        uci: l.bestMoveUci,
        san: l.bestMoveSan,
        lossPawns: Math.min(4, lossPawns),
        prob: typeof hit?.humanLikelihood === 'number' ? hit.humanLikelihood : 0,
        color: palette[idx % palette.length],
      };
    });
    return { levelLabels, ratingSeries, scatter };
  }, [showAdvancedCharts, activeAnalysis.fen, activeAnalysis.lines, moveHistory, humanLevel, sideToMove]);

  const perfModeLabel =
    performanceMode === 'battery_saver'
      ? 'Battery Saver'
      : performanceMode === 'performance'
        ? 'Performance'
        : performanceMode === 'automatic'
          ? 'Automatic'
          : 'Balanced';

  return (
    <div className="flex flex-col gap-3">
      {/* Bot Strength & Strategic Playing Style */}
      <div className="rounded-xl bg-[#14120F] border border-[#D4A84F]/30 p-3.5 space-y-2.5 shadow-[0_6px_18px_rgba(0,0,0,0.25)]">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Bot className="w-4 h-4 text-[#D4A84F]" />
            <h3 className="text-xs font-semibold text-[#F4EFE6]">Bot Strength &amp; Style</h3>
          </div>
          <span className="font-mono-tabular text-xs font-bold text-[#E6BC64]">
            {settings.botElo} Elo
          </span>
        </div>

        <input
          type="range"
          min={800}
          max={3200}
          step={100}
          value={settings.botElo}
          onChange={(e) => onUpdateSettings({ botElo: Number(e.target.value) })}
          className="w-full accent-[#D4A84F] cursor-pointer"
        />
        <div className="flex items-center justify-between text-[10px] text-[#8E8577] font-mono-tabular">
          <span>800</span>
          <span>2000 Expert</span>
          <span>3200 Max</span>
        </div>

        {/* Compact Opponent Style summary (opens pre-game Match & Bot Personality setup) */}
        <div className="space-y-2 pt-0.5">
          <div className="flex items-center justify-between gap-2 px-2.5 py-2 rounded-lg bg-[#191713] border border-white/8 text-[11px]">
            <div className="inline-flex items-center gap-1.5 min-w-0">
              {!humanBotEnabled ? (
                <span className="text-[#D4A84F] shrink-0">
                  <BotStyleIcon iconKey={activeBotStyleMeta.iconKey} className="w-3.5 h-3.5" />
                </span>
              ) : (
                <User className="w-3.5 h-3.5 text-[#F2C94C] shrink-0" />
              )}
              <span className="text-[#9E9689] shrink-0">Opponent:</span>
              <span className="font-semibold text-[#EAE3D5] truncate">
                {humanBotEnabled
                  ? `Human (${HUMAN_LEVELS.find((l) => l.id === humanLevel)?.label})`
                  : `${activeBotStyleMeta.label} · ${activeBotStyleMeta.styleTag}`}
              </span>
            </div>
            {onOpenNewGame && (
              <button
                type="button"
                onClick={onOpenNewGame}
                className="text-[11px] font-semibold text-[#D4A84F] hover:text-[#E8C472] cursor-pointer whitespace-nowrap shrink-0"
              >
                Setup…
              </button>
            )}
          </div>

          <label className="flex items-center justify-between gap-2 pt-0.5 text-[11px] text-[#C8BFAF] cursor-pointer">
            <span className="inline-flex items-center gap-1.5">
              <User className="w-3 h-3 text-[#F2C94C]" />
              <span>Human-like bot moves</span>
            </span>
            <input
              type="checkbox"
              checked={humanBotEnabled}
              onChange={(e) => onToggleHumanBot(e.target.checked)}
              className="accent-[#F2C94C]"
            />
          </label>
        </div>

        {/* Mode switch */}
        <div className="flex items-center justify-between gap-2 pt-2 border-t border-white/6">
          <span className="text-xs text-[#B8AFA0]">Mode</span>
          <div className="flex items-center gap-1 p-0.5 rounded bg-[#141310] border border-white/8">
            <button
              type="button"
              onClick={() => onUpdateSettings({ gameMode: 'analysis' })}
              className={`py-1 px-2 rounded text-[11px] font-medium transition-colors cursor-pointer whitespace-nowrap ${
                settings.gameMode === 'analysis'
                  ? 'bg-[#2D2922] text-[#D4A84F] font-semibold'
                  : 'text-[#968E80] hover:text-[#F2EDE4]'
              }`}
            >
              Analysis
            </button>
            <button
              type="button"
              onClick={() => {
                onToggleHumanBot(false);
                onUpdateSettings({ gameMode: 'play_bot', humanBotEnabled: false });
              }}
              className={`py-1 px-2 rounded text-[11px] font-medium transition-colors cursor-pointer whitespace-nowrap ${
                settings.gameMode === 'play_bot' && !humanBotEnabled
                  ? 'bg-[#D4A84F] text-[#161512] font-semibold'
                  : 'text-[#968E80] hover:text-[#F2EDE4]'
              }`}
            >
              Bot
            </button>
            <button
              type="button"
              onClick={() => {
                onToggleHumanBot(true);
                onUpdateSettings({ gameMode: 'play_bot', humanBotEnabled: true });
              }}
              className={`py-1 px-2 rounded text-[11px] font-medium transition-colors cursor-pointer whitespace-nowrap ${
                settings.gameMode === 'play_bot' && humanBotEnabled
                  ? 'bg-[#D4A84F] text-[#161512] font-semibold'
                  : 'text-[#968E80] hover:text-[#F2EDE4]'
              }`}
            >
              Human
            </button>
          </div>
        </div>

        {settings.gameMode === 'play_bot' && (
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs text-[#B8AFA0]">Your Color</span>
            <div className="flex items-center gap-1 p-0.5 rounded bg-[#141310] border border-white/8">
              <button
                type="button"
                onClick={() => onUpdateSettings({ playerColor: 'white', orientation: 'white' })}
                className={`px-2.5 py-1 text-[11px] rounded font-medium cursor-pointer ${
                  settings.playerColor === 'white'
                    ? 'bg-[#EFE7D6] text-[#161512] font-semibold'
                    : 'text-[#968E80]'
                }`}
              >
                White
              </button>
              <button
                type="button"
                onClick={() => onUpdateSettings({ playerColor: 'black', orientation: 'black' })}
                className={`px-2.5 py-1 text-[11px] rounded font-medium cursor-pointer ${
                  settings.playerColor === 'black'
                    ? 'bg-[#3A352C] text-[#F2EDE4] font-semibold'
                    : 'text-[#968E80]'
                }`}
              >
                Black
              </button>
            </div>
          </div>
        )}

        {/* Live Bot Thinking Telemetry (real Stockfish worker output, throttled) */}
        {botThinkingStats && (
          <div className="mt-2 pt-2 border-t border-[#D4A84F]/20 rounded-lg bg-[#0F0E0B] px-2.5 py-2 space-y-1">
            <div className="flex items-center justify-between text-[10px]">
              <span className="font-semibold text-[#E8C574] inline-flex items-center gap-1.5">
                <span className="w-1.5 h-1.5 rounded-full bg-[#D4A84F] animate-pulse" />
                {botThinkingStats.isBook ? 'Opening Book' : 'Bot Thinking…'}
              </span>
              <span className="font-mono-tabular text-[#D6CEC0]">
                {botThinkingStats.isBook
                  ? botThinkingStats.bestMoveSan
                  : `d${botThinkingStats.depth}/${botThinkingStats.targetDepth} · ${(botThinkingStats.elapsedMs / 1000).toFixed(1)}s`}
              </span>
            </div>
            {!botThinkingStats.isBook && (
              <>
                <div className="flex items-center justify-between text-[10px] font-mono-tabular text-[#9E9689]">
                  <span>
                    {botThinkingStats.nodes >= 1000
                      ? `${(botThinkingStats.nodes / 1000).toFixed(1)}k nodes`
                      : `${botThinkingStats.nodes} nodes`}
                    {botThinkingStats.nps > 0 ? ` · ${formatNps(botThinkingStats.nps)}` : ''}
                  </span>
                  <span className="text-[#E6BC64] font-semibold">
                    {formatEvalScore(botThinkingStats.scoreType, botThinkingStats.scoreWhite)}
                  </span>
                </div>
                {botThinkingStats.pvSan.length > 0 && (
                  <p className="text-[10px] font-mono-tabular text-[#B8AFA0] truncate">
                    PV: {botThinkingStats.pvSan.join(' ')}
                  </p>
                )}
              </>
            )}
          </div>
        )}

        <p className="text-[10px] text-[#8FA87C] leading-snug pt-0.5">
          Mode: <span className="font-semibold text-[#D6CEC0]">{perfModeLabel}</span>
          {isPowerSaverActive
            ? ' · 1 engine worker active to keep your device cool & smooth.'
            : ' · Optimized multi-worker analysis active.'}
        </p>
      </div>

      {/* Live Engine Controls (Stockfish Engine vs Human Engine) */}
      <div className="rounded-xl bg-[#14120F] border border-white/10 p-3.5 space-y-2.5 shadow-[0_6px_18px_rgba(0,0,0,0.25)]">
        {/* Engine Persona Switcher */}
        <div className="flex items-center justify-between gap-2 pb-2 border-b border-white/8">
          <span className="text-[11px] font-semibold uppercase tracking-wider text-[#A89F91]">
            Engine Type
          </span>
          <div className="inline-flex items-center p-0.5 rounded-lg bg-[#1C1A16] border border-white/10">
            <button
              type="button"
              onClick={() => onUpdateSettings({ enginePersona: 'stockfish', suggestionSource: 'engine' })}
              className={`px-2.5 py-1 rounded-md text-[11px] font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                (settings.enginePersona ?? 'stockfish') === 'stockfish'
                  ? 'bg-[#D4A84F] text-[#15130E]'
                  : 'text-[#9E9689] hover:text-[#F2EDE4]'
              }`}
            >
              Stockfish
            </button>
            <button
              type="button"
              onClick={() => onUpdateSettings({ enginePersona: 'human', suggestionSource: 'human' })}
              className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-[11px] font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                settings.enginePersona === 'human'
                  ? 'bg-[#D4A84F] text-[#15130E]'
                  : 'text-[#9E9689] hover:text-[#F2EDE4]'
              }`}
            >
              <User className="w-3 h-3" />
              <span>Human Engine</span>
            </button>
          </div>
        </div>

        {(settings.enginePersona ?? 'stockfish') === 'stockfish' ? (
          <div className="space-y-2 pb-2 border-b border-white/8">
            <div className="flex items-center justify-between gap-2">
              <div className="inline-flex items-center gap-1.5 min-w-0">
                <span className="text-[#D4A84F] shrink-0">
                  <BotStyleIcon iconKey={activeEngineStyleMeta.iconKey} className="w-3.5 h-3.5" />
                </span>
                <span className="text-xs font-semibold text-[#F4EFE6] truncate">
                  {activeEngineStyleMeta.label}
                </span>
                <span className="text-[11px] text-[#9E9689] truncate">
                  · {activeEngineStyleMeta.styleTag}
                </span>
              </div>
              <span className="font-mono-tabular text-[11px] font-semibold text-[#E6BC64] shrink-0">
                {engineEloLimit > 0 && engineEloLimit < 3200 ? `${engineEloLimit} Elo` : 'Full 3200'}
              </span>
            </div>

            <div className="grid grid-cols-2 gap-1">
              {BOT_STYLES.map((st) => {
                const active = engineStyle === st.id;
                return (
                  <button
                    key={st.id}
                    type="button"
                    onClick={() =>
                      onUpdateSettings({
                        enginePersona: 'stockfish',
                        suggestionSource: 'engine',
                        engineStyle: st.id as BotPlayingStyle,
                      })
                    }
                    title={`${st.label} (${st.styleTag}): ${st.description}`}
                    className={`min-h-[36px] px-2 py-1.5 rounded-lg flex items-center gap-1.5 text-left transition-colors cursor-pointer ${
                      active
                        ? 'bg-[#D4A84F] text-[#15120D] font-semibold'
                        : 'bg-[#191713] text-[#B8AFA0] hover:text-[#F2EDE4] border border-white/6'
                    }`}
                  >
                    <BotStyleIcon
                      iconKey={st.iconKey}
                      className={`w-3.5 h-3.5 shrink-0 ${active ? 'text-[#15120D]' : 'text-[#D4A84F]'}`}
                    />
                    <span className="text-[11px] leading-tight truncate">{st.label}</span>
                  </button>
                );
              })}
            </div>

            <p className="text-[11px] text-[#9E9689] leading-snug">
              {activeEngineStyleMeta.description}
            </p>

            {/* Optional Analysis Elo Calibration (800-3200) */}
            <div className="flex items-center gap-2 pt-1 text-[11px] text-[#B8AFA0]">
              <button
                type="button"
                onClick={() =>
                  onUpdateSettings({
                    engineEloLimit: engineEloLimit > 0 && engineEloLimit < 3200 ? 0 : 2000,
                  })
                }
                className={`px-2 py-1 rounded text-[10px] font-semibold border transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                  engineEloLimit === 0 || engineEloLimit >= 3200
                    ? 'bg-[#2C271E] border-[#D4A84F]/50 text-[#E6BC64]'
                    : 'bg-[#191713] border-white/10 text-[#9E9689] hover:text-[#F2EDE4]'
                }`}
                title="Toggle between Full Stockfish 3200 analysis and calibrated Elo difficulty"
              >
                {engineEloLimit > 0 && engineEloLimit < 3200 ? 'Calibrated Elo' : 'Max Strength'}
              </button>
              <input
                type="range"
                min={800}
                max={3200}
                step={100}
                value={engineEloLimit > 0 ? engineEloLimit : 3200}
                onChange={(e) => {
                  const val = Number(e.target.value);
                  onUpdateSettings({ engineEloLimit: val >= 3200 ? 0 : val });
                }}
                className="flex-1 accent-[#D4A84F] cursor-pointer"
                aria-label="Analysis Engine Elo"
              />
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-4 gap-1">
            {HUMAN_LEVELS.map((lvl) => (
              <button
                key={lvl.id}
                type="button"
                onClick={() => onChangeHumanLevel(lvl.id)}
                title={`${lvl.label} (~${lvl.approxElo} Elo): ${lvl.description}`}
                className={`py-1 rounded text-[10px] font-semibold transition-colors cursor-pointer ${
                  humanLevel === lvl.id
                    ? 'bg-[#D4A84F]/22 border border-[#D4A84F]/70 text-[#F2C94C]'
                    : 'bg-[#1C1A16] border border-white/8 text-[#9E9689] hover:text-[#F2EDE4]'
                }`}
              >
                {lvl.id === 'gm' ? 'GM 2600' : `${lvl.label} ${lvl.approxElo}`}
              </button>
            ))}
          </div>
        )}

        <div className="flex items-center justify-between gap-2">
          <div className="min-w-0">
            <div className="text-xs font-semibold text-[#F4EFE6] truncate">{engineName}</div>
            <div className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-[10px] text-[#A89F91] font-mono-tabular">
              <span className="text-[#F2EDE4]">
                d{activeAnalysis.depth || 0}/{settings.engineInfinite ? '∞' : activeAnalysis.targetDepth || settings.engineDepth}
              </span>
              {activeAnalysis.seldepth > 0 && (
                <span>sd{activeAnalysis.seldepth}</span>
              )}
              <span>·</span>
              <span>{formatNodes(activeAnalysis.nodes)} n</span>
              <span>·</span>
              <span>{formatNps(activeAnalysis.nps)}</span>
              {activeAnalysis.elapsedMs > 0 && (
                <>
                  <span>·</span>
                  <span>{(activeAnalysis.elapsedMs / 1000).toFixed(1)}s</span>
                </>
              )}
              <span>·</span>
              <span className={statusBadgeClass(activeAnalysis.status, activeAnalysis.isSearching)}>
                {formatStatusLabel(activeAnalysis.status, activeAnalysis.isSearching)}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              onClick={() => onUpdateSettings({ showArrows: !settings.showArrows })}
              className={`p-2 rounded-md border transition-colors cursor-pointer ${
                settings.showArrows
                  ? 'bg-[#D4A84F]/15 border-[#D4A84F]/40 text-[#D4A84F]'
                  : 'bg-[#26231D] border-white/10 text-[#A89F91] hover:text-[#F2EDE4]'
              }`}
              title="Toggle best move arrows"
            >
              {settings.showArrows ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
            </button>
            {onClearHash && (
              <button
                type="button"
                onClick={onClearHash}
                className="p-2 rounded-md bg-[#26231D] border border-white/10 text-[#A89F91] hover:text-[#F2EDE4] cursor-pointer"
                title="Clear Stockfish hash table"
                aria-label="Clear engine hash"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            )}
            <button
              type="button"
              onClick={() => onUpdateSettings({ engineEnabled: !settings.engineEnabled })}
              className={`flex items-center gap-1 px-2.5 py-1.5 rounded-md text-xs font-medium cursor-pointer ${
                settings.engineEnabled
                  ? 'bg-[#D4A84F] text-[#161512] hover:bg-[#E0B760]'
                  : 'bg-[#2B2720] text-[#F2EDE4] hover:bg-[#363129]'
              }`}
            >
              {settings.engineEnabled ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
              <span>{settings.engineEnabled ? 'Pause' : 'Start'}</span>
            </button>
            <button
              type="button"
              onClick={onOpenSettings}
              className="p-2 rounded-md bg-[#26231D] border border-white/10 text-[#A89F91] hover:text-[#F2EDE4] cursor-pointer"
              title="Settings"
            >
              <SlidersHorizontal className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        <div className="flex items-center gap-3 pt-1.5 border-t border-white/6 text-[11px] text-[#B8AFA0]">
          <label className="flex items-center gap-2 flex-1">
            <span className="whitespace-nowrap">Depth</span>
            <input
              type="range"
              min={1}
              max={30}
              value={settings.engineDepth}
              disabled={settings.engineInfinite}
              onChange={(e) => onUpdateSettings({ engineDepth: Number(e.target.value) })}
              className="flex-1 accent-[#D4A84F] cursor-pointer"
            />
            <span className="font-mono-tabular text-[#F2EDE4] w-5 text-right">{settings.engineDepth}</span>
          </label>
          <label className="inline-flex items-center gap-1.5 cursor-pointer shrink-0">
            <input
              type="checkbox"
              checked={settings.engineInfinite}
              onChange={(e) => onUpdateSettings({ engineInfinite: e.target.checked })}
              className="accent-[#D4A84F]"
            />
            <span>Infinite</span>
          </label>
        </div>

        {settings.engineDepth >= 22 && !settings.engineInfinite && (
          <p className="text-[10px] text-[#A89F91] leading-snug">
            Depth {settings.engineDepth} is sent directly to Stockfish (`go depth {settings.engineDepth}`). Single-threaded lite WASM may take longer on complex positions.
          </p>
        )}

        {/* Unified #86D638 Arrow Hierarchy Legend (matches board arrows across all modes) */}
        {settings.showArrows && (
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 pt-1.5 border-t border-white/6 text-[10px] text-[#B8AFA0]">
            <span className="inline-flex items-center gap-1.5">
              <span className="w-4 h-4 rounded-full bg-[#86D638] text-[#0E1408] text-[9px] font-black inline-flex items-center justify-center">1</span>
              <span className="text-[#F2EDE4]">Best</span>
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-4 h-4 rounded-full bg-[#86D638] text-[#0E1408] text-[9px] font-black inline-flex items-center justify-center">2</span>
              <span>Decent</span>
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-4 h-4 rounded-full bg-[#86D638] text-[#0E1408] text-[9px] font-black inline-flex items-center justify-center">3</span>
              <span>Worse</span>
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-3 border-t-2 border-dashed border-[#86D638]/75" />
              <span>Reply</span>
            </span>
          </div>
        )}
      </div>

      {/* Play Human Moves Card (Unified Gold Theme) */}
      {onPlayHumanMove && (
        <div className="rounded-xl bg-[#14120F] border border-[#D4A84F]/30 p-3.5 space-y-2.5 shadow-[0_6px_18px_rgba(0,0,0,0.25)]">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <User className="w-4 h-4 text-[#F2C94C] shrink-0" />
              <div className="min-w-0">
                <div className="text-xs font-semibold text-[#F4EFE6]">Human Moves</div>
                <div className="text-[10px] text-[#9E9689] truncate">
                  {humanSuggestion
                    ? `${humanSuggestion.san} · ${humanSuggestion.reasoning}`
                    : 'Natural theory & practical Stockfish-verified moves'}
                </div>
              </div>
            </div>
            <button
              type="button"
              disabled={!humanSuggestion}
              onClick={onPlayHumanMove}
              className="px-2.5 py-1.5 rounded-md bg-[#F2C94C] hover:bg-[#F7D76B] disabled:opacity-40 text-[#14120E] text-xs font-semibold cursor-pointer whitespace-nowrap shrink-0 transition-colors"
            >
              {humanSuggestion ? `Play ${humanSuggestion.san}` : 'Thinking…'}
            </button>
          </div>
          <div className="grid grid-cols-4 gap-1">
            {HUMAN_LEVELS.map((lvl) => (
              <button
                key={lvl.id}
                type="button"
                onClick={() => onChangeHumanLevel(lvl.id)}
                title={`${lvl.label} (~${lvl.approxElo} Elo): ${lvl.description}`}
                className={`py-1 rounded text-[10px] font-medium transition-colors cursor-pointer ${
                  humanLevel === lvl.id
                    ? 'bg-[#D4A84F]/20 border border-[#D4A84F]/70 text-[#F2C94C] font-semibold'
                    : 'bg-[#141310] border border-white/6 text-[#9E9689] hover:text-[#F2EDE4]'
                }`}
              >
                {lvl.id === 'gm' ? 'GM 2600' : `${lvl.label} ${lvl.approxElo}`}
              </button>
            ))}
          </div>
          <label className="flex items-center justify-between gap-2 pt-1 text-[11px] text-[#C8BFAF] cursor-pointer">
            <span>Show Human move in board advisor bar</span>
            <input
              type="checkbox"
              checked={settings.suggestionSource === 'human'}
              onChange={(e) => onUpdateSettings({ suggestionSource: e.target.checked ? 'human' : 'engine' })}
              className="accent-[#F2C94C]"
            />
          </label>
        </div>
      )}

      {engineError && (
        <div className="rounded-lg bg-red-950/50 border border-red-500/30 px-3 py-2 text-xs text-red-200">
          {engineError}
        </div>
      )}

      {/* Real Tactical & Positional Intelligence Card */}
      {tacticalInsight && (
        <div className="rounded-xl bg-[#14120F] border border-white/10 p-3.5 space-y-2 shadow-[0_6px_18px_rgba(0,0,0,0.25)]">
          <div className="flex items-start gap-2">
            <Swords className="w-4 h-4 text-[#D4A84F] shrink-0 mt-0.5" />
            <div className="min-w-0 flex-1">
              <div className="text-xs font-semibold text-[#F4EFE6]">{tacticalInsight.title}</div>
              <p className="text-[11px] text-[#B8AFA0] leading-relaxed mt-0.5">
                {tacticalInsight.description}
              </p>
            </div>
          </div>

          {tacticalInsight.motifs.length > 0 && (
            <div className="space-y-1 border-t border-white/5 pt-2">
              {tacticalInsight.motifs.slice(0, 3).map((m, i) => (
                <div key={i} className="text-[11px] text-[#D8D0C2]">
                  <span className="text-[#E8B84B] font-medium">· {m.title}:</span>{' '}
                  <span className="text-[#A89F91]">{m.description}</span>
                </div>
              ))}
            </div>
          )}

          {positional && (
            <div className="grid grid-cols-2 gap-1.5 pt-2 border-t border-white/5 text-[10px] font-mono-tabular text-[#B8AFA0]">
              <div className="flex items-center justify-between px-2 py-1 rounded bg-black/25">
                <span>Mobility W/B</span>
                <span className="text-[#F2EDE4]">{positional.whiteMobility}/{positional.blackMobility}</span>
              </div>
              <div className="flex items-center justify-between px-2 py-1 rounded bg-black/25">
                <span>Center W/B</span>
                <span className="text-[#F2EDE4]">{positional.whiteCenterControl}/{positional.blackCenterControl}</span>
              </div>
              <div className="flex items-center justify-between px-2 py-1 rounded bg-black/25">
                <span className="inline-flex items-center gap-1"><Shield size={10} /> King W/B</span>
                <span className="text-[#F2EDE4]">{positional.whiteKingSafety}/{positional.blackKingSafety}</span>
              </div>
              <div className="flex items-center justify-between px-2 py-1 rounded bg-black/25">
                <span>Phase</span>
                <span className="text-[#D4A84F] capitalize">{positional.phase}</span>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Dual Human vs Engine Comparison Card (Maia-style, grounded in real Stockfish MultiPV) */}
      {dualComparison && (
        <div className="rounded-xl bg-[#14120F] border border-[#D4A84F]/25 p-3.5 space-y-2.5 shadow-[0_6px_18px_rgba(0,0,0,0.25)]">
          <div className="grid grid-cols-2 gap-2">
            <div className="rounded-lg bg-[#1A1713] border border-white/8 px-2.5 py-2 text-center">
              <div className="text-[10px] uppercase tracking-wider text-[#9E9689]">White Win %</div>
              <div className="font-mono-tabular text-base font-bold text-[#F2C94C] mt-0.5">
                {dualComparison.whiteWinPct.toFixed(1)}%
              </div>
            </div>
            <div className="rounded-lg bg-[#1A1713] border border-white/8 px-2.5 py-2 text-center">
              <div className="text-[10px] uppercase tracking-wider text-[#9E9689]">
                Eval (d{activeAnalysis.depth || 0})
              </div>
              <div className="font-mono-tabular text-base font-bold text-[#F2EDE4] mt-0.5">
                {dualComparison.evalLabel}
              </div>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2 text-[11px]">
            <div className="rounded-lg bg-[#110F0C] border border-white/6 p-2 space-y-1">
              <div className="flex items-center justify-between text-[10px] uppercase tracking-wider text-[#E6BC64] font-semibold pb-1 border-b border-white/6">
                <span>Human ({humanLevel})</span>
                <span>Lik.</span>
              </div>
              {dualComparison.humanMoves.map((m) => (
                <button
                  key={`h-${m.uci}`}
                  type="button"
                  onClick={() => onPlayUciSequence([m.uci])}
                  className="w-full flex items-center justify-between px-1 py-0.5 rounded hover:bg-white/[0.06] font-mono-tabular cursor-pointer"
                >
                  <span className="text-[#F2EDE4] font-semibold">{m.san}</span>
                  <span className="text-[#D4A84F]">{m.prob}%</span>
                </button>
              ))}
            </div>

            <div className="rounded-lg bg-[#110F0C] border border-white/6 p-2 space-y-1">
              <div className="flex items-center justify-between text-[10px] uppercase tracking-wider text-emerald-400 font-semibold pb-1 border-b border-white/6">
                <span>Stockfish</span>
                <span>Eval</span>
              </div>
              {dualComparison.engineMoves.map((m) => (
                <button
                  key={`e-${m.uci}`}
                  type="button"
                  onClick={() => onPlayUciSequence([m.uci])}
                  className="w-full flex items-center justify-between px-1 py-0.5 rounded hover:bg-white/[0.06] font-mono-tabular cursor-pointer"
                >
                  <span className="text-[#F2EDE4] font-semibold">{m.san}</span>
                  <span className="text-emerald-300">{m.evalText}</span>
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-1">
            <div className="flex items-center justify-between text-[10px] text-[#9E9689]">
              <span className="font-semibold text-[#D6CEC0]">Human Blunder Spread</span>
              <span className="font-mono-tabular">
                <span className="text-emerald-400">{dualComparison.bestShare}% Best</span> ·{' '}
                <span className="text-[#E6BC64]">{dualComparison.mehShare}% Ok</span> ·{' '}
                <span className="text-red-400">{dualComparison.blunderShare}% Risk</span>
              </span>
            </div>
            <div className="h-2 rounded-full overflow-hidden flex bg-[#1C1A16]">
              <div
                className="bg-emerald-500 transition-all"
                style={{ width: `${dualComparison.bestShare}%` }}
              />
              <div
                className="bg-[#D4A84F] transition-all"
                style={{ width: `${dualComparison.mehShare}%` }}
              />
              <div
                className="bg-red-500 transition-all"
                style={{ width: `${dualComparison.blunderShare}%` }}
              />
            </div>
          </div>

          <button
            type="button"
            onClick={() => setShowAdvancedCharts((v) => !v)}
            className="w-full py-1.5 rounded-lg bg-[#1B1813] hover:bg-[#25211B] border border-white/8 text-[11px] font-semibold text-[#D4A84F] cursor-pointer"
          >
            {showAdvancedCharts ? 'Hide Move Map & Rating Curves' : 'Show Move Map & Rating Curves'}
          </button>

          {showAdvancedCharts && advancedMaiaCharts && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-1">
              {/* Moves by Rating (real rankHumanEngineLines across 4 levels) */}
              <div className="rounded-lg bg-[#110F0C] border border-white/8 p-2.5 space-y-1.5">
                <div className="text-[10px] font-semibold text-[#E6BC64]">Moves by Rating</div>
                <svg viewBox="0 0 180 86" className="w-full h-24 block">
                  {[0, 25, 50].map((pct) => {
                    const y = 72 - (pct / 60) * 60;
                    return (
                      <line key={pct} x1={18} x2={172} y1={y} y2={y} stroke="rgba(255,255,255,0.08)" strokeDasharray="2 2" />
                    );
                  })}
                  {advancedMaiaCharts.levelLabels.map((lbl, i) => (
                    <text key={lbl} x={22 + (i / 3) * 144} y={82} fontSize="7" textAnchor="middle" fill="#8E8577">
                      {lbl}
                    </text>
                  ))}
                  {advancedMaiaCharts.ratingSeries.map((s) => {
                    const path = s.probs
                      .map((p, i) => `${i === 0 ? 'M' : 'L'}${(22 + (i / 3) * 144).toFixed(1)},${Math.max(6, 72 - (Math.min(60, p) / 60) * 60).toFixed(1)}`)
                      .join(' ');
                    return <path key={s.uci} d={path} fill="none" stroke={s.color} strokeWidth="1.8" strokeLinejoin="round" />;
                  })}
                </svg>
                <div className="flex flex-wrap gap-x-2 gap-y-0.5 text-[9px] font-mono-tabular">
                  {advancedMaiaCharts.ratingSeries.map((s) => (
                    <span key={s.uci} style={{ color: s.color }}>{s.san}</span>
                  ))}
                </div>
              </div>

              {/* Move Map Scatter Plot (SF Loss vs Human Likelihood) */}
              <div className="rounded-lg bg-[#110F0C] border border-white/8 p-2.5 space-y-1.5">
                <div className="text-[10px] font-semibold text-[#E6BC64]">Move Map (Loss vs Human %)</div>
                <svg viewBox="0 0 180 86" className="w-full h-24 block">
                  <line x1={20} x2={170} y1={72} y2={72} stroke="rgba(255,255,255,0.12)" />
                  <line x1={20} x2={20} y1={10} y2={72} stroke="rgba(255,255,255,0.12)" />
                  <text x={22} y={82} fontSize="7" fill="#D64F45">-4.0 Blunder</text>
                  <text x={168} y={82} fontSize="7" textAnchor="end" fill="#7BC436">0.0 Best</text>
                  {advancedMaiaCharts.scatter.map((pt) => {
                    const cx = 166 - (pt.lossPawns / 4) * 140;
                    const cy = Math.max(12, 70 - (Math.min(60, pt.prob) / 60) * 56);
                    return (
                      <g key={pt.uci} className="cursor-pointer" onClick={() => onPlayUciSequence([pt.uci])}>
                        <circle cx={cx} cy={cy} r={5} fill={pt.color} stroke="#110F0C" strokeWidth="1" />
                        <text x={cx} y={cy - 7} fontSize="7" textAnchor="middle" fill="#F2EDE4">{pt.san}</text>
                      </g>
                    );
                  })}
                </svg>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Best 3 Moves for White / Black */}
      <LineBlock
        title={
          settings.enginePersona === 'human'
            ? 'Top 3 Human Moves · White'
            : engineStyle !== 'universal'
              ? `Best 3 · White (${activeEngineStyleMeta.label})`
              : 'Best 3 Moves for White'
        }
        badgeText={sideToMove === 'w' ? 'To Move' : opponentSubtitle}
        analysis={whiteAnalysis}
        isPrimaryTurn={sideToMove === 'w'}
        opponentMode={settings.opponentEvalMode}
        showWdl={settings.showWdl}
        onPreviewCandidate={onPreviewCandidate}
        previewLabel={previewLabel}
        onClearPreview={onClearPreview}
        onPlaySequence={(ucis, flip) => {
          if (sideToMove === 'b' && settings.opponentEvalMode === 'responses') {
            const topBlack = activeAnalysis.lines[0]?.bestMoveUci;
            if (topBlack) {
              onPlayUciSequence([topBlack, ...ucis], false);
              return;
            }
          }
          onPlayUciSequence(ucis, flip);
        }}
      />

      <LineBlock
        title={
          settings.enginePersona === 'human'
            ? 'Top 3 Human Moves · Black'
            : engineStyle !== 'universal'
              ? `Best 3 · Black (${activeEngineStyleMeta.label})`
              : 'Best 3 Moves for Black'
        }
        badgeText={sideToMove === 'b' ? 'To Move' : opponentSubtitle}
        analysis={blackAnalysis}
        isPrimaryTurn={sideToMove === 'b'}
        opponentMode={settings.opponentEvalMode}
        showWdl={settings.showWdl}
        onPreviewCandidate={onPreviewCandidate}
        previewLabel={previewLabel}
        onClearPreview={onClearPreview}
        onPlaySequence={(ucis, flip) => {
          if (sideToMove === 'w' && settings.opponentEvalMode === 'responses') {
            const topWhite = activeAnalysis.lines[0]?.bestMoveUci;
            if (topWhite) {
              onPlayUciSequence([topWhite, ...ucis], false);
              return;
            }
          }
          onPlayUciSequence(ucis, flip);
        }}
      />

      {/* Expandable Grounded AI Coach */}
      <div className="rounded-xl bg-[#14120F] border border-white/10 p-3.5 shadow-[0_6px_18px_rgba(0,0,0,0.25)]">
        <button
          type="button"
          onClick={() => setShowCoach((v) => !v)}
          className="w-full flex items-center justify-between text-xs font-semibold text-[#E8C574] cursor-pointer"
        >
          <span className="inline-flex items-center gap-1.5">
            <MessageSquare size={13} />
            AI Chess Coach (Grounded in Stockfish)
          </span>
          <span className="text-[11px] text-[#A89F91]">{showCoach ? 'Hide' : 'Open'}</span>
        </button>
        {showCoach && (
          <div className="mt-3 pt-3 border-t border-white/8">
            <AICoachPanel
              fen={activeAnalysis.fen}
              moveHistory={moveHistory}
              engineLines={activeAnalysis.lines}
              openingLabel={openingLabel}
              tactics={tacticalInsight?.motifs.map((m) => `${m.title}: ${m.description}`) ?? []}
              positional={positional?.highlights ?? []}
              lastMoveSummary={lastMoveSummary}
              pendingQuestion={pendingCoachQuestion}
              onClearPendingQuestion={onClearPendingCoachQuestion}
            />
          </div>
        )}
      </div>
    </div>
  );
});
