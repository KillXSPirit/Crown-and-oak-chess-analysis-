import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Chess, type Square, validateFen } from 'chess.js';
import {
  Award,
  BookOpen,
  Bot,
  ChevronFirst,
  ChevronLast,
  ChevronLeft,
  ChevronRight,
  Cpu,
  Crown,
  FlipVertical2,
  FolderOpen,
  Lightbulb,
  ListOrdered,
  PanelRightClose,
  PanelRightOpen,
  Play,
  Puzzle,
  Redo2,
  RotateCcw,
  Settings,
  Trophy,
  Undo2,
  User,
  Wrench,
} from 'lucide-react';
import { AnalysisPanel } from './components/AnalysisPanel';
import { BotStyleIcon } from './components/BotStyleIcon';
import { ChessBoard } from './components/ChessBoard';
import { ChessClock } from './components/ChessClock';
import { ChessPiece } from './components/ChessPiece';
import { ClassificationIcon } from './components/ClassificationBadge';
import { EvalBar } from './components/EvalBar';
import { EvalGraph } from './components/EvalGraph';
import { GameReviewPanel } from './components/GameReviewPanel';
import { LibraryStatsPanel } from './components/LibraryStatsPanel';
import { MoveHistoryPanel } from './components/MoveHistoryPanel';
import { NewGameModal } from './components/NewGameModal';
import { OpeningAssistant } from './components/OpeningAssistant';
import { OpeningExplorer } from './components/OpeningExplorer';
import { OpeningTrainer } from './components/OpeningTrainer';
import { PerformanceDashboard } from './components/PerformanceDashboard';
import { PuzzlesPanel, type ActivePuzzleSession } from './components/PuzzlesPanel';
import { ToolsAndSettings } from './components/ToolsAndSettings';
import { detectCurrentOpening } from './data/openings';
import type {
  AppSettings,
  BoardPiece,
  BotPlayingStyle,
  BotThinkingStats,
  ClockState,
  EngineLine,
  FavoritePosition,
  GameVariant,
  MoveClassification,
  MoveRecord,
  PerformanceMode,
  PieceColor,
  PieceType,
  PlayerProfile,
  PuzzleItem,
  PuzzleProgress,
  PuzzleSolveEntry,
  RealMoveEval,
  SavedGame,
  SideAnalysis,
  SidebarTab,
  TimeControlId,
} from './types/chess';
import {
  loadFavoritePositions,
  loadPlayerProfile,
  loadPuzzleProgress,
  loadSavedGames,
  saveFavoritePositions,
  saveGames,
  savePlayerProfile,
  savePuzzleProgress,
} from './utils/storage';
import { applyCompletedGameToProfile, mapTimeControlToRatingCategory } from './utils/ratings';
import { getTimeControlPreset } from './utils/timeControls';
import {
  BOT_STYLES,
  computeBotThinkDelayMs,
  getBotStyleMeta,
  getPersonalitySearchProfile,
  rankAnalysisLinesByStyle,
  selectBotMoveByStyle,
} from './utils/botSelector';
import { HUMAN_LEVELS, rankHumanEngineLines, selectHumanMove, type HumanLevelId } from './utils/humanMoveSelector';
import {
  START_FEN,
  buildMoveHistoryFromSanList,
  buildOpponentFen,
  buildPgnFromMoves,
  computeMaterialSummary,
  formatEvalScore,
  generateChess960Fen,
} from './utils/chessHelpers';
import {
  CLASSIFICATION_META,
  buildGameReviewReport,
  classifyEvaluatedMove,
  isMoveInBookOnly,
  type GameReviewReport,
} from './utils/gameReview';
import { disposeAudioEngine, playChessSound, setSoundConfig, unlockAudioEngine } from './utils/sound';
import { StockfishWorkerClient, eloToStockfishConfig, pruneEvalCache } from './utils/stockfishEngine';
import { usePerformanceGovernor } from './utils/performanceGovernor';

const SETTINGS_STORAGE_KEY = 'crown_oak_settings_v7';
const EMPTY_ENGINE_LINES: EngineLine[] = [];

const DEFAULT_SETTINGS: AppSettings = {
  theme: 'dark',
  accentColor: 'gold',
  orientation: 'white',
  boardSize: 0,
  showCoordinates: true,
  showLegalMoves: true,
  showArrows: true,
  soundEnabled: true,
  soundVolume: 85,
  animationSpeedMs: 160,
  blindfoldMode: false,
  premoveEnabled: false,
  blunderPrevention: false,
  engineEnabled: true,
  engineDepth: 14,
  engineMoveTimeMs: 0,
  engineInfinite: false,
  engineThreads: 1,
  multiPv: 3,
  hashMb: 32,
  showWdl: true,
  opponentEvalMode: 'responses',
  gameMode: 'analysis',
  gameVariant: 'standard',
  timeControl: 'untimed',
  botElo: 1800,
  botStyle: 'universal',
  engineStyle: 'universal',
  engineEloLimit: 0,
  playerColor: 'white',
  boardTheme: 'classic_green',
  pieceStyle: 'staunton',
  adaptiveDepth: true,
  phonkCutscenes: false,
  humanBotEnabled: false,
  humanLevel: 'club',
  suggestionSource: 'engine',
  enginePersona: 'stockfish',
  powerSaverMode: 'auto',
  performanceMode: 'automatic',
  botMoveTimeMs: 0,
};

function loadSavedSettings(): AppSettings {
  try {
    const raw = localStorage.getItem(SETTINGS_STORAGE_KEY);
    if (!raw) return DEFAULT_SETTINGS;
    const parsed = JSON.parse(raw) as Partial<AppSettings>;
    return { ...DEFAULT_SETTINGS, ...parsed };
  } catch {
    return DEFAULT_SETTINGS;
  }
}

interface GameSnapshot {
  initialFen: string;
  moves: MoveRecord[];
  currentPly: number;
}

export default function App() {
  const [settings, setSettings] = useState<AppSettings>(loadSavedSettings);
  const [activeTab, setActiveTab] = useState<SidebarTab>('analysis');
  const [sidebarCollapsed, setSidebarCollapsed] = useState<boolean>(false);
  const [mobilePanelOpen, setMobilePanelOpen] = useState<boolean>(false);
  const [isDraggingPgn, setIsDraggingPgn] = useState<boolean>(false);
  const [dismissedAssistantId, setDismissedAssistantId] = useState<string | null>(null);
  const lastAutoSavedPgnRef = useRef<string | null>(null);
  const gameStartedAtRef = useRef<number>(Date.now());

  // Game timeline state
  const [initialFen, setInitialFen] = useState<string>(START_FEN);
  const [moves, setMoves] = useState<MoveRecord[]>([]);
  const [currentPly, setCurrentPly] = useState<number>(0);

  // Action-level undo/redo stack
  const [undoStack, setUndoStack] = useState<GameSnapshot[]>([]);
  const [redoStack, setRedoStack] = useState<GameSnapshot[]>([]);

  // Board Editor state
  const [isEditorMode, setIsEditorMode] = useState<boolean>(false);
  const [editorFen, setEditorFen] = useState<string>(START_FEN);
  const [editorBrush, setEditorBrush] = useState<BoardPiece | 'erase'>({ color: 'w', type: 'q' });
  const [editorTurn, setEditorTurn] = useState<PieceColor>('w');
  const [editorError, setEditorError] = useState<string | null>(null);

  // Responsive viewport
  const [viewport, setViewport] = useState<{ width: number; height: number }>(() => ({
    width: typeof window !== 'undefined' ? window.innerWidth : 1440,
    height: typeof window !== 'undefined' ? window.innerHeight : 900,
  }));

  // Stockfish Engine State
  const [engineName, setEngineName] = useState<string>('Stockfish 19 Lite WASM');
  const [engineError, setEngineError] = useState<string | null>(null);
  const [isBotThinking, setIsBotThinking] = useState<boolean>(false);
  const [botThinkingStats, setBotThinkingStats] = useState<BotThinkingStats | null>(null);
  const [isPageVisible, setIsPageVisible] = useState<boolean>(() =>
    typeof document !== 'undefined' ? !document.hidden : true
  );

  // Game Review State (genuine Stockfish WASM sequential analysis)
  const [isReviewing, setIsReviewing] = useState<boolean>(false);
  const [reviewProgress, setReviewProgress] = useState<{ current: number; total: number } | null>(null);
  const [reviewDepth, setReviewDepth] = useState<number>(10);
  const [reviewReport, setReviewReport] = useState<GameReviewReport | null>(null);
  const [realEvalsByPly, setRealEvalsByPly] = useState<Map<number, RealMoveEval>>(() => new Map());
  const [botLastReasoning, setBotLastReasoning] = useState<string | null>(null);
  const humanLevel: HumanLevelId = settings.humanLevel ?? 'club';
  const humanBotEnabled = Boolean(settings.humanBotEnabled);
  const enginePersona = settings.enginePersona ?? 'stockfish';
  const engineStyle: BotPlayingStyle = settings.engineStyle ?? 'universal';
  const engineEloLimit = settings.engineEloLimit ?? 0;
  const activeEngineStyleMeta = useMemo(() => getBotStyleMeta(engineStyle), [engineStyle]);
  const suggestionSource = enginePersona === 'human' || settings.suggestionSource === 'human' ? 'human' : 'engine';
  const [pendingCoachQuestion, setPendingCoachQuestion] = useState<string | null>(null);
  const [previewState, setPreviewState] = useState<{
    fen: string;
    uciSequence: string[];
    label: string;
  } | null>(null);
  const reviewCancelledRef = useRef<boolean>(false);

  // Library, Favorites, Player Profile & Puzzle Progress (persisted in localStorage via storage.ts)
  const [playerProfile, setPlayerProfile] = useState<PlayerProfile>(() => loadPlayerProfile());
  const [savedGames, setSavedGames] = useState<SavedGame[]>(() => loadSavedGames());
  const [favoritePositions, setFavoritePositions] = useState<FavoritePosition[]>(() =>
    loadFavoritePositions()
  );
  const [puzzleProgress, setPuzzleProgress] = useState<PuzzleProgress>(() => loadPuzzleProgress());
  const [puzzleSession, setPuzzleSession] = useState<ActivePuzzleSession | null>(null);
  const [newGameModalOpen, setNewGameModalOpen] = useState(false);
  const [engineModeDrawerOpen, setEngineModeDrawerOpen] = useState(false);
  const puzzleReplyTimerRef = useRef<number | null>(null);

  useEffect(() => {
    savePlayerProfile(playerProfile);
  }, [playerProfile]);

  // Real Chess Clock State
  const [clockState, setClockState] = useState<ClockState>(() => {
    const preset = getTimeControlPreset(DEFAULT_SETTINGS.timeControl);
    return {
      whiteMs: preset.baseMs,
      blackMs: preset.baseMs,
      incrementMs: preset.incrementMs,
      running: false,
      activeColor: 'w',
      flaggedColor: null,
    };
  });
  const lastClockTickRef = useRef<number | null>(null);

  useEffect(() => {
    saveGames(savedGames);
  }, [savedGames]);

  useEffect(() => {
    saveFavoritePositions(favoritePositions);
  }, [favoritePositions]);

  useEffect(() => {
    savePuzzleProgress(puzzleProgress);
  }, [puzzleProgress]);

  useEffect(() => {
    return () => {
      if (puzzleReplyTimerRef.current !== null) {
        window.clearTimeout(puzzleReplyTimerRef.current);
      }
    };
  }, []);

  // Reset clocks whenever user switches time control preset
  const prevTimeControlRef = useRef(settings.timeControl);
  useEffect(() => {
    if (prevTimeControlRef.current === settings.timeControl) return;
    prevTimeControlRef.current = settings.timeControl;
    const preset = getTimeControlPreset(settings.timeControl);
    lastClockTickRef.current = null;
    setClockState({
      whiteMs: preset.baseMs,
      blackMs: preset.baseMs,
      incrementMs: preset.incrementMs,
      running: false,
      activeColor: sideToMoveFallback(initialFen),
      flaggedColor: null,
    });
  }, [settings.timeControl, initialFen]);

  function sideToMoveFallback(fen: string): PieceColor {
    return fen.split(' ')[1] === 'b' ? 'b' : 'w';
  }

  const currentFen = useMemo(() => {
    if (isEditorMode) return editorFen;
    if (currentPly === 0 || moves.length === 0) return initialFen;
    return moves[currentPly - 1]?.fenAfter ?? initialFen;
  }, [isEditorMode, editorFen, currentPly, moves, initialFen]);

  // Always exit candidate preview when the real board position changes
  useEffect(() => {
    setPreviewState(null);
  }, [currentFen]);

  const sideToMove: PieceColor = useMemo(() => {
    const parts = currentFen.split(' ');
    return parts[1] === 'b' ? 'b' : 'w';
  }, [currentFen]);

  const [activeAnalysis, setActiveAnalysis] = useState<SideAnalysis>({
    color: 'w',
    fen: START_FEN,
    depth: 0,
    seldepth: 0,
    targetDepth: DEFAULT_SETTINGS.engineDepth,
    nodes: 0,
    nps: 0,
    elapsedMs: 0,
    status: 'idle',
    isSearching: false,
    lines: [],
  });

  const [opponentAnalysis, setOpponentAnalysis] = useState<SideAnalysis>({
    color: 'b',
    fen: START_FEN,
    depth: 0,
    seldepth: 0,
    targetDepth: DEFAULT_SETTINGS.engineDepth,
    nodes: 0,
    nps: 0,
    elapsedMs: 0,
    status: 'idle',
    isSearching: false,
    lines: [],
  });

  const primaryWorkerRef = useRef<StockfishWorkerClient | null>(null);
  const secondaryWorkerRef = useRef<StockfishWorkerClient | null>(null);
  const botWorkerRef = useRef<StockfishWorkerClient | null>(null);
  const reviewWorkerRef = useRef<StockfishWorkerClient | null>(null);
  const lastOpponentTargetFenRef = useRef<string | null>(null);

  useEffect(() => {
    try {
      localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(settings));
    } catch {
      // Ignore
    }
  }, [settings]);

  // Pre-unlock Web Audio on first tap/key gesture for zero-latency sound on iOS/iPadOS & desktop
  useEffect(() => {
    const cleanupUnlock = unlockAudioEngine();
    return () => {
      cleanupUnlock();
      disposeAudioEngine();
    };
  }, []);

  // Keep master audio engine synchronized with volume & mute settings
  useEffect(() => {
    setSoundConfig({ enabled: settings.soundEnabled, volume: settings.soundVolume });
  }, [settings.soundEnabled, settings.soundVolume]);

  const updateSettings = useCallback((patch: Partial<AppSettings>) => {
    setSettings((prev) => ({ ...prev, ...patch }));
  }, []);

  useEffect(() => {
    let rafId: number | null = null;
    const handleResize = () => {
      if (rafId !== null) return;
      rafId = window.requestAnimationFrame(() => {
        rafId = null;
        const w = window.innerWidth;
        const h = window.innerHeight;
        setViewport((prev) => {
          // Ignore small height-only changes from mobile browser URL bar show/hide while scrolling
          if (prev.width === w && Math.abs(prev.height - h) < 72) return prev;
          return { width: w, height: h };
        });
      });
    };
    window.addEventListener('resize', handleResize, { passive: true });
    return () => {
      window.removeEventListener('resize', handleResize);
      if (rafId !== null) window.cancelAnimationFrame(rafId);
    };
  }, []);

  const isMobile = viewport.width < 768;
  const isCoarsePointer = useMemo(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return false;
    return window.matchMedia('(pointer: coarse)').matches;
  }, []);
  const performanceMode: PerformanceMode =
    settings.performanceMode ??
    (settings.powerSaverMode === 'on'
      ? 'battery_saver'
      : settings.powerSaverMode === 'off'
        ? 'performance'
        : 'automatic');
  const isEngineBusy =
    activeAnalysis.isSearching || opponentAnalysis.isSearching || isBotThinking || isReviewing;
  const { budget: perfBudget, capabilities: deviceCapabilities } = usePerformanceGovernor({
    mode: performanceMode,
    requestedHashMb: settings.hashMb,
    requestedDepth: settings.engineDepth,
    requestedMultiPv: settings.multiPv,
    requestedAnimationMs: settings.animationSpeedMs,
    workload: settings.engineWorkload,
    animationQuality: settings.animationQuality,
    reducedEffects: settings.reducedEffects,
    viewportWidth: viewport.width,
    isCoarsePointer,
    isPageVisible,
    isEngineBusy,
  });
  const isPowerSaverActive = perfBudget.isPowerSaverActive;
  const effectiveHashMb = perfBudget.effectiveHashMb;
  const engineThrottleMs = perfBudget.engineThrottleMs;
  const botThrottleMs = perfBudget.botThrottleMs;

  // Trim eval cache memory whenever performance budget tightens (e.g., thermal step-down / Battery Saver)
  useEffect(() => {
    pruneEvalCache(perfBudget.evalCacheLimit);
  }, [perfBudget.evalCacheLimit]);

  const evalBarWidthPx = isMobile ? 20 : 28;
  const evalBarGapPx = isMobile ? 6 : 10;
  const evalBarOffsetPx = evalBarWidthPx + evalBarGapPx;

  const computedBoardSizePx = useMemo(() => {
    const maxAllowedWidth = isMobile
      ? viewport.width - 16 - evalBarOffsetPx
      : viewport.width < 1024
        ? viewport.width - 48 - evalBarOffsetPx
        : sidebarCollapsed
          ? Math.min(viewport.width - 80 - evalBarOffsetPx, 780)
          : Math.min(viewport.width - 510 - evalBarOffsetPx, 700);

    if (settings.boardSize > 0) {
      return Math.max(260, Math.min(settings.boardSize, maxAllowedWidth));
    }

    if (isMobile) {
      return Math.max(264, Math.min(430, maxAllowedWidth));
    }
    if (viewport.width < 1024) {
      return Math.max(360, Math.min(560, maxAllowedWidth, viewport.height - 280));
    }
    return Math.max(420, Math.min(600, maxAllowedWidth, viewport.height - 260));
  }, [settings.boardSize, viewport.width, viewport.height, isMobile, evalBarOffsetPx, sidebarCollapsed]);

  const getSecondaryWorker = useCallback((): StockfishWorkerClient => {
    if (!secondaryWorkerRef.current) {
      secondaryWorkerRef.current = new StockfishWorkerClient();
    }
    return secondaryWorkerRef.current;
  }, []);

  const getBotWorker = useCallback((): StockfishWorkerClient => {
    if (!botWorkerRef.current) {
      botWorkerRef.current = new StockfishWorkerClient();
    }
    return botWorkerRef.current;
  }, []);

  const getReviewWorker = useCallback((): StockfishWorkerClient => {
    if (!reviewWorkerRef.current) {
      reviewWorkerRef.current = new StockfishWorkerClient();
    }
    return reviewWorkerRef.current;
  }, []);

  useEffect(() => {
    const primary = new StockfishWorkerClient(
      (name) => setEngineName(name),
      (status, detail) => {
        if (status === 'error' && detail) setEngineError(detail);
      }
    );
    primaryWorkerRef.current = primary;

    // Optional URL ?fen= loader
    try {
      const urlFen = new URLSearchParams(window.location.search).get('fen');
      if (urlFen && validateFen(urlFen).ok) {
        const ch = new Chess(urlFen);
        setInitialFen(ch.fen());
        setMoves([]);
        setCurrentPly(0);
      }
    } catch {
      // ignore invalid URL fen
    }

    return () => {
      reviewCancelledRef.current = true;
      primary.terminate();
      secondaryWorkerRef.current?.terminate();
      botWorkerRef.current?.terminate();
      reviewWorkerRef.current?.terminate();
      primaryWorkerRef.current = null;
      secondaryWorkerRef.current = null;
      botWorkerRef.current = null;
      reviewWorkerRef.current = null;
    };
  }, []);

  useEffect(() => {
    const handleVisibilityChange = () => {
      const visible = !document.hidden;
      setIsPageVisible(visible);
      if (!visible) {
        primaryWorkerRef.current?.stop();
        secondaryWorkerRef.current?.stop();
        botWorkerRef.current?.stop();
      }
    };
    document.addEventListener('visibilitychange', handleVisibilityChange);
    return () => {
      document.removeEventListener('visibilitychange', handleVisibilityChange);
    };
  }, []);

  // Reclaim RAM/CPU by terminating idle auxiliary WASM workers (secondary/bot/review)
  useEffect(() => {
    const intervalMs = 35000;
    const idleLimitMs = perfBudget.idleTerminateMs;
    const timer = window.setInterval(() => {
      const now = Date.now();
      if (
        secondaryWorkerRef.current &&
        !secondaryWorkerRef.current.isBusy() &&
        now - secondaryWorkerRef.current.getLastActivityAt() > idleLimitMs
      ) {
        secondaryWorkerRef.current.terminate();
        secondaryWorkerRef.current = null;
      }
      if (
        botWorkerRef.current &&
        settings.gameMode !== 'play_bot' &&
        !botWorkerRef.current.isBusy() &&
        now - botWorkerRef.current.getLastActivityAt() > idleLimitMs
      ) {
        botWorkerRef.current.terminate();
        botWorkerRef.current = null;
      }
      if (
        reviewWorkerRef.current &&
        !isReviewing &&
        !reviewWorkerRef.current.isBusy() &&
        now - reviewWorkerRef.current.getLastActivityAt() > idleLimitMs
      ) {
        reviewWorkerRef.current.terminate();
        reviewWorkerRef.current = null;
      }
    }, intervalMs);
    return () => window.clearInterval(timer);
  }, [perfBudget.idleTerminateMs, settings.gameMode, isReviewing]);

  // Keyboard shortcuts for fast review & board control
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      if (e.key === 'ArrowLeft') {
        e.preventDefault();
        setCurrentPly((p) => Math.max(0, p - 1));
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        setCurrentPly((p) => Math.min(moves.length, p + 1));
      } else if (e.key === 'Home') {
        e.preventDefault();
        setCurrentPly(0);
      } else if (e.key === 'End') {
        e.preventDefault();
        setCurrentPly(moves.length);
      } else if (e.key.toLowerCase() === 'f' && !e.metaKey && !e.ctrlKey) {
        updateSettings({ orientation: settings.orientation === 'white' ? 'black' : 'white' });
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [moves.length, settings.orientation, updateSettings]);

  const gameStatus = useMemo(() => {
    if (isEditorMode) {
      return { isGameOver: false, inCheck: false, label: 'Board Editor Mode' };
    }
    if (clockState.flaggedColor) {
      const winner = clockState.flaggedColor === 'w' ? 'Black' : 'White';
      return { isGameOver: true, inCheck: false, label: `Time Out · ${winner} wins` };
    }
    try {
      const chess = new Chess(currentFen);
      if (chess.isCheckmate()) {
        const winner = chess.turn() === 'w' ? 'Black' : 'White';
        return { isGameOver: true, inCheck: true, label: `Checkmate · ${winner} wins` };
      }
      if (chess.isStalemate()) {
        return { isGameOver: true, inCheck: false, label: 'Draw · Stalemate' };
      }
      if (chess.isInsufficientMaterial()) {
        return { isGameOver: true, inCheck: false, label: 'Draw · Insufficient Material' };
      }
      if (chess.isThreefoldRepetition()) {
        return { isGameOver: false, inCheck: chess.isCheck(), label: 'Threefold Repetition' };
      }
      if (chess.isDraw()) {
        return { isGameOver: true, inCheck: false, label: 'Draw · 50-Move Rule' };
      }
      if (chess.isCheck()) {
        return {
          isGameOver: false,
          inCheck: true,
          label: `${chess.turn() === 'w' ? 'White' : 'Black'} in Check`,
        };
      }
      return {
        isGameOver: false,
        inCheck: false,
        label: `${chess.turn() === 'w' ? 'White' : 'Black'} to move`,
      };
    } catch {
      return { isGameOver: true, inCheck: false, label: 'Invalid Position' };
    }
  }, [currentFen, isEditorMode, clockState.flaggedColor]);

  // Adaptive countdown tick for real chess clocks:
  // pauses completely when tab is hidden, ticks at 500ms (>20s remaining) to cut React re-renders 5x,
  // and switches to 100ms only in the final 20 seconds.
  const activeClockRemainingMs =
    clockState.activeColor === 'w' ? clockState.whiteMs : clockState.blackMs;
  const isClockLowTime = activeClockRemainingMs <= 20_000;

  useEffect(() => {
    if (
      settings.timeControl === 'untimed' ||
      !isPageVisible ||
      !clockState.running ||
      clockState.flaggedColor ||
      gameStatus.isGameOver ||
      isEditorMode ||
      puzzleSession
    ) {
      lastClockTickRef.current = null;
      return;
    }

    const tickMs = isClockLowTime ? 100 : 500;
    lastClockTickRef.current = performance.now();
    const timer = window.setInterval(() => {
      const now = performance.now();
      const prev = lastClockTickRef.current ?? now;
      const elapsed = Math.max(0, now - prev);
      lastClockTickRef.current = now;

      setClockState((cs) => {
        if (!cs.running || cs.flaggedColor) return cs;
        const field = cs.activeColor === 'w' ? 'whiteMs' : 'blackMs';
        const nextVal = Math.max(0, cs[field] - elapsed);
        if (nextVal <= 0) {
          if (settings.soundEnabled) playChessSound('game_end');
          return {
            ...cs,
            [field]: 0,
            running: false,
            flaggedColor: cs.activeColor,
          };
        }
        return { ...cs, [field]: nextVal };
      });
    }, tickMs);

    return () => window.clearInterval(timer);
  }, [
    settings.timeControl,
    settings.soundEnabled,
    isPageVisible,
    isClockLowTime,
    clockState.running,
    clockState.flaggedColor,
    gameStatus.isGameOver,
    isEditorMode,
    puzzleSession,
  ]);

  const commitSnapshot = useCallback(
    (nextInitialFen: string, nextMoves: MoveRecord[], nextPly: number) => {
      setUndoStack((prev) => [...prev.slice(-49), { initialFen, moves, currentPly }]);
      setRedoStack([]);
      setInitialFen(nextInitialFen);
      setMoves(nextMoves);
      setCurrentPly(nextPly);
    },
    [initialFen, moves, currentPly]
  );

  const applyPuzzleResult = useCallback(
    (puzzle: PuzzleItem, solved: boolean, startedAt?: number) => {
      const today = new Date().toISOString().slice(0, 10);
      const elapsedSec = startedAt ? Math.max(1, Math.round((Date.now() - startedAt) / 1000)) : undefined;
      let moveSan = puzzle.solutionUci[0] ?? '';
      try {
        const tmp = new Chess(puzzle.fen);
        const firstUci = puzzle.solutionUci[0];
        if (firstUci && firstUci.length >= 4) {
          const m = tmp.move({
            from: firstUci.slice(0, 2),
            to: firstUci.slice(2, 4),
            promotion: firstUci.length > 4 ? (firstUci[4] as PieceType) : undefined,
          });
          if (m) moveSan = m.san;
        }
      } catch {
        // Keep raw UCI fallback
      }
      setPuzzleProgress((prev) => {
        const alreadySolved = prev.solvedIds.includes(puzzle.id);
        const delta = solved ? (alreadySolved ? 0 : Math.max(8, Math.round((puzzle.rating - prev.rating) * 0.08 + 16))) : -12;
        const nextRating = Math.max(600, Math.min(2800, prev.rating + delta));
        const nextStreak = solved ? prev.streak + 1 : 0;
        const nextBest = Math.max(prev.bestStreak, nextStreak);
        const nextThemeStats = { ...prev.themeStats };
        for (const t of puzzle.themes) {
          const cur = nextThemeStats[t] ?? { attempts: 0, solved: 0 };
          nextThemeStats[t] = {
            attempts: cur.attempts + 1,
            solved: cur.solved + (solved ? 1 : 0),
          };
        }
        const entry: PuzzleSolveEntry = {
          puzzleId: puzzle.id,
          title: puzzle.title,
          san: moveSan,
          solved,
          ratingDelta: delta,
          elapsedSec: elapsedSec ?? 0,
          theme: puzzle.themes[0] ?? 'tactics',
          timestamp: Date.now(),
        };
        const nextRecent = [entry, ...(prev.recentSolves ?? [])].slice(0, 10);
        return {
          ...prev,
          rating: nextRating,
          solvedIds: solved && !alreadySolved ? [...prev.solvedIds, puzzle.id] : prev.solvedIds,
          failedIds: !solved && !prev.failedIds.includes(puzzle.id) ? [...prev.failedIds, puzzle.id] : prev.failedIds,
          streak: nextStreak,
          bestStreak: nextBest,
          lastAttemptDate: today,
          themeStats: nextThemeStats,
          recentSolves: nextRecent,
        };
      });
    },
    []
  );

  const handleMove = useCallback(
    (from: string, to: string, promotion?: PieceType): boolean => {
      if (isEditorMode || clockState.flaggedColor) return false;

      // Interactive Puzzle Verification Mode on main board
      if (puzzleSession && puzzleSession.status !== 'solved') {
        const expected = puzzleSession.puzzle.solutionUci[puzzleSession.stepIndex];
        const attempted = `${from}${to}${promotion ?? ''}`;
        const matches =
          expected === attempted ||
          (expected && expected.length === 5 && !promotion && expected === `${from}${to}q`);

        if (!matches) {
          if (settings.soundEnabled) playChessSound('illegal');
          if (puzzleSession.attempts === 0) {
            applyPuzzleResult(puzzleSession.puzzle, false, puzzleSession.startedAt);
          }
          setPuzzleSession((prev) =>
            prev ? { ...prev, status: 'wrong', attempts: prev.attempts + 1 } : null
          );
          return false;
        }

        try {
          const chess = new Chess(currentFen);
          const fenBefore = chess.fen();
          const finalPromo = expected.length > 4 ? (expected[4] as PieceType) : promotion;
          const move = chess.move({ from, to, promotion: finalPromo });
          if (!move) return false;

          const baseMoves = moves.slice(0, currentPly);
          const newRecord: MoveRecord = {
            ply: baseMoves.length + 1,
            san: move.san,
            uci: `${move.from}${move.to}${move.promotion ?? ''}`,
            from: move.from,
            to: move.to,
            color: move.color,
            fenBefore,
            fenAfter: chess.fen(),
            captured: move.captured,
            promotion: move.promotion,
            flags: move.flags,
          };
          const nextMoves = [...baseMoves, newRecord];
          commitSnapshot(initialFen, nextMoves, nextMoves.length);

          if (settings.soundEnabled) {
            if (chess.isCheckmate()) {
              playChessSound('checkmate');
            }
            else if (chess.isCheck()) playChessSound('check');
            else if (move.promotion) playChessSound('promote');
            else if (move.captured) playChessSound('capture');
            else playChessSound('move');
          }

          const replyIdx = puzzleSession.stepIndex + 1;
          if (replyIdx >= puzzleSession.puzzle.solutionUci.length) {
            if (puzzleSession.attempts === 0) {
              applyPuzzleResult(puzzleSession.puzzle, true, puzzleSession.startedAt);
            } else {
              setPuzzleProgress((prev) =>
                prev.solvedIds.includes(puzzleSession.puzzle.id)
                  ? prev
                  : { ...prev, solvedIds: [...prev.solvedIds, puzzleSession.puzzle.id] }
              );
            }
            setPuzzleSession((prev) => (prev ? { ...prev, status: 'solved' } : null));
          } else {
            const replyUci = puzzleSession.puzzle.solutionUci[replyIdx];
            setPuzzleSession((prev) =>
              prev ? { ...prev, stepIndex: replyIdx + 1, status: 'solving' } : null
            );
            puzzleReplyTimerRef.current = window.setTimeout(() => {
              try {
                const rc = new Chess(newRecord.fenAfter);
                const rBefore = rc.fen();
                const rm = rc.move({
                  from: replyUci.slice(0, 2),
                  to: replyUci.slice(2, 4),
                  promotion: replyUci.length > 4 ? (replyUci[4] as PieceType) : undefined,
                });
                if (rm) {
                  const replyRec: MoveRecord = {
                    ply: nextMoves.length + 1,
                    san: rm.san,
                    uci: `${rm.from}${rm.to}${rm.promotion ?? ''}`,
                    from: rm.from,
                    to: rm.to,
                    color: rm.color,
                    fenBefore: rBefore,
                    fenAfter: rc.fen(),
                    captured: rm.captured,
                    promotion: rm.promotion,
                    flags: rm.flags,
                  };
                  setMoves((cur) => {
                    const updated = [...cur, replyRec];
                    setCurrentPly(updated.length);
                    return updated;
                  });
                  if (settings.soundEnabled) {
                    playChessSound(rm.captured ? 'capture' : 'move');
                  }
                }
              } catch {
                // ignore
              }
            }, 340);
          }
          return true;
        } catch {
          return false;
        }
      }

      try {
        const chess = new Chess(currentFen);
        const fenBefore = chess.fen();
        const move = chess.move({ from, to, promotion });
        if (!move) return false;

        const fenAfter = chess.fen();
        const baseMoves = moves.slice(0, currentPly);
        const newRecord: MoveRecord = {
          ply: baseMoves.length + 1,
          san: move.san,
          uci: `${move.from}${move.to}${move.promotion ?? ''}`,
          from: move.from,
          to: move.to,
          color: move.color,
          fenBefore,
          fenAfter,
          captured: move.captured,
          promotion: move.promotion,
          flags: move.flags,
        };

        commitSnapshot(initialFen, [...baseMoves, newRecord], baseMoves.length + 1);

        // Advance chess clock & apply increment cleanly
        if (settings.timeControl !== 'untimed') {
          const isOver =
            chess.isCheckmate() || chess.isDraw() || chess.isStalemate() || chess.isInsufficientMaterial();
          setClockState((cs) => {
            const moverField = move.color === 'w' ? 'whiteMs' : 'blackMs';
            return {
              ...cs,
              [moverField]: cs[moverField] + cs.incrementMs,
              activeColor: chess.turn(),
              running: !isOver,
            };
          });
          lastClockTickRef.current = performance.now();
        }

        if (settings.soundEnabled) {
          if (chess.isCheckmate()) {
            playChessSound('checkmate');
          }
          else if (chess.isDraw() || chess.isStalemate() || chess.isInsufficientMaterial()) playChessSound('game_end');
          else if (chess.isCheck()) playChessSound('check');
          else if (move.promotion) playChessSound('promote');
          else if (move.isKingsideCastle() || move.isQueensideCastle()) playChessSound('castle');
          else if (move.captured) playChessSound('capture');
          else playChessSound('move');
        }
        return true;
      } catch {
        if (settings.soundEnabled) playChessSound('illegal');
        return false;
      }
    },
    [
      isEditorMode,
      clockState.flaggedColor,
      puzzleSession,
      applyPuzzleResult,
      currentFen,
      moves,
      currentPly,
      initialFen,
      commitSnapshot,
      settings.soundEnabled,
      settings.timeControl,
    ]
  );

  const activeSanHistory = useMemo(
    () => moves.slice(0, currentPly).map((m) => m.san),
    [moves, currentPly]
  );

  const currentOpening = useMemo(() => {
    const isStandardStart =
      !initialFen ||
      initialFen.trim() === START_FEN.trim() ||
      initialFen.startsWith('rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR');
    return isStandardStart ? detectCurrentOpening(activeSanHistory, currentFen) : null;
  }, [initialFen, activeSanHistory, currentFen]);

  // Play vs Bot with genuine Stockfish MultiPV candidates, 6 strategic styles, ELO calibration, & live thinking telemetry
  useEffect(() => {
    if (
      settings.gameMode !== 'play_bot' ||
      !isPageVisible ||
      isEditorMode ||
      gameStatus.isGameOver ||
      isReviewing ||
      Boolean(puzzleSession)
    ) {
      setIsBotThinking(false);
      setBotThinkingStats(null);
      return;
    }

    const botColor: PieceColor = settings.playerColor === 'white' ? 'b' : 'w';
    if (sideToMove !== botColor) {
      setIsBotThinking(false);
      setBotThinkingStats(null);
      return;
    }

    const botWorker = getBotWorker();

    let cancelled = false;
    let replyTimer: number | null = null;
    const thinkStartedAt = typeof performance !== 'undefined' ? performance.now() : Date.now();

    setIsBotThinking(true);
    const cfg = eloToStockfishConfig(settings.botElo);

    // Adaptive depth + personality-calibrated Stockfish search profile
    const isSimplifiedEndgame = moves.length > 0 && currentPly >= 36;
    const personalitySearch = getPersonalitySearchProfile({
      style: settings.botStyle,
      elo: settings.botElo,
      ply: currentPly,
      isEndgame: isSimplifiedEndgame,
      inCheck: gameStatus.inCheck,
      baseMultiPv: cfg.multiPv,
      baseBookMaxPly: cfg.bookMaxPly,
    });
    let tacticalBoost = 0;
    if (settings.adaptiveDepth) {
      if (gameStatus.inCheck) tacticalBoost += 2;
      if (isSimplifiedEndgame) tacticalBoost += cfg.endgameDepthBonus;
    }
    const baseBotDepth =
      settings.botElo >= 3100 ? Math.max(cfg.suggestedDepth, Math.min(30, settings.engineDepth)) : cfg.suggestedDepth;
    const botDepth = Math.max(1, Math.min(30, baseBotDepth + tacticalBoost + personalitySearch.depthBonus));
    const userBotTimeMs = settings.botMoveTimeMs ?? 0;
    const calibratedMoveTimeMs = Math.round(cfg.moveTimeMs * personalitySearch.timeMultiplier);
    const effectiveBotMoveTimeMs =
      userBotTimeMs > 0
        ? userBotTimeMs
        : isPowerSaverActive
          ? Math.min(calibratedMoveTimeMs, 1800)
          : calibratedMoveTimeMs;

    setBotThinkingStats({
      depth: 0,
      seldepth: 0,
      targetDepth: botDepth,
      nodes: 0,
      nps: 0,
      elapsedMs: 0,
      scoreType: 'cp',
      scoreWhite: 0,
      pvSan: [],
      bestMoveSan: '',
      targetElo: settings.botElo,
      style: settings.botStyle,
      isBook: false,
    });

    // Respect calibrated ELO & personality opening book knowledge cutoff
    if (
      settings.botElo >= 1150 &&
      currentOpening &&
      currentPly < personalitySearch.bookMaxPly &&
      currentOpening.moves.length > currentPly
    ) {
      const nextSan = currentOpening.moves[currentPly];
      if (nextSan) {
        try {
          const testChess = new Chess(currentFen);
          const legal = testChess.move(nextSan);
          if (legal) {
            setBotThinkingStats((prev) =>
              prev ? { ...prev, isBook: true, bestMoveSan: legal.san, pvSan: [legal.san] } : prev
            );
            const bookDelay = computeBotThinkDelayMs({
              fen: currentFen,
              ply: currentPly,
              elo: settings.botElo,
              animationSpeedMs: settings.animationSpeedMs,
              isBook: true,
            });
            replyTimer = window.setTimeout(() => {
              if (cancelled) return;
              setIsBotThinking(false);
              setBotThinkingStats(null);
              setBotLastReasoning(`Book: ${currentOpening.openingGroup}`);
              handleMove(legal.from, legal.to, legal.promotion);
            }, bookDelay);
            return () => {
              cancelled = true;
              if (replyTimer !== null) window.clearTimeout(replyTimer);
              setIsBotThinking(false);
              setBotThinkingStats(null);
            };
          }
        } catch {
          // Fall through to Stockfish search
        }
      }
    }

    const targetThinkMs = computeBotThinkDelayMs({
      fen: currentFen,
      ply: currentPly,
      elo: settings.botElo,
      animationSpeedMs: settings.animationSpeedMs,
      isBook: false,
    });

    const recentFens = moves
      .slice(Math.max(0, currentPly - 8), currentPly)
      .map((m) => m.fenAfter);

    let candidateLines: EngineLine[] = [];
    const botMultiPv = humanBotEnabled ? 4 : personalitySearch.multiPv;

    botWorker.analyze({
      fen: currentFen,
      depth: botDepth,
      movetimeMs: effectiveBotMoveTimeMs > 0 ? effectiveBotMoveTimeMs : undefined,
      multiPv: botMultiPv,
      hashMb: effectiveHashMb,
      showWdl: false,
      limitStrength: humanBotEnabled ? false : cfg.limitStrength,
      elo: !humanBotEnabled && cfg.limitStrength ? cfg.uciElo : undefined,
      skillLevel: humanBotEnabled ? 20 : cfg.skillLevel,
      throttleMs: botThrottleMs,
      onUpdate: (lines, depth, seldepth, nodes, nps, elapsedMs) => {
        if (cancelled) return;
        candidateLines = lines;
        const top = lines[0];
        setBotThinkingStats({
          depth,
          seldepth,
          targetDepth: botDepth,
          nodes,
          nps,
          elapsedMs,
          scoreType: top?.scoreType ?? 'cp',
          scoreWhite: top?.scoreWhite ?? 0,
          pvSan: top ? top.pvMoves.slice(0, 6).map((p) => p.san) : [],
          bestMoveSan: top?.bestMoveSan ?? '',
          targetElo: settings.botElo,
          style: settings.botStyle,
          isBook: false,
        });
      },
      onBestMove: (defaultBestMoveUci) => {
        if (cancelled) return;
        const elapsed = (typeof performance !== 'undefined' ? performance.now() : Date.now()) - thinkStartedAt;
        const remainingDelay = Math.max(0, Math.round(targetThinkMs - elapsed));

        const commitBotMove = () => {
          if (cancelled) return;
          setIsBotThinking(false);
          setBotThinkingStats(null);

          if (humanBotEnabled) {
            const humanPick = selectHumanMove({
              fen: currentFen,
              sanHistory: activeSanHistory,
              candidates: candidateLines,
              level: humanLevel,
              preferVariety: true,
            });
            if (humanPick?.uci && humanPick.uci.length >= 4) {
              setBotLastReasoning(`Human (${humanLevel}): ${humanPick.reasoning}`);
              handleMove(
                humanPick.uci.slice(0, 2),
                humanPick.uci.slice(2, 4),
                humanPick.uci.length > 4 ? (humanPick.uci[4] as PieceType) : undefined
              );
              return;
            }
          }

          const picked = selectBotMoveByStyle({
            fen: currentFen,
            candidates: candidateLines,
            style: settings.botStyle,
            elo: settings.botElo,
            recentFens,
            ply: currentPly,
          });

          const chosenUci = picked?.line.bestMoveUci || defaultBestMoveUci;
          if (picked?.reasoning) setBotLastReasoning(picked.reasoning);

          if (chosenUci && chosenUci.length >= 4) {
            const from = chosenUci.slice(0, 2);
            const to = chosenUci.slice(2, 4);
            const promotion = chosenUci.length > 4 ? (chosenUci[4] as PieceType) : undefined;
            handleMove(from, to, promotion);
          }
        };

        if (remainingDelay > 15) {
          replyTimer = window.setTimeout(commitBotMove, remainingDelay);
        } else {
          commitBotMove();
        }
      },
      onError: () => {
        if (!cancelled) {
          setIsBotThinking(false);
          setBotThinkingStats(null);
        }
      },
    });

    return () => {
      cancelled = true;
      if (replyTimer !== null) window.clearTimeout(replyTimer);
      botWorker.stop();
      setIsBotThinking(false);
      setBotThinkingStats(null);
    };
  }, [
    currentFen,
    sideToMove,
    activeSanHistory,
    moves,
    isPageVisible,
    isPowerSaverActive,
    effectiveHashMb,
    botThrottleMs,
    settings.gameMode,
    settings.playerColor,
    settings.botElo,
    settings.botStyle,
    settings.botMoveTimeMs,
    settings.adaptiveDepth,
    settings.engineDepth,
    settings.animationSpeedMs,
    humanBotEnabled,
    humanLevel,
    isEditorMode,
    isReviewing,
    gameStatus.isGameOver,
    gameStatus.inCheck,
    currentOpening,
    currentPly,
    puzzleSession,
    getBotWorker,
    handleMove,
  ]);

  // Run live analysis up to depth 30
  useEffect(() => {
    const primary = primaryWorkerRef.current;
    if (!primary) return;

    lastOpponentTargetFenRef.current = null;
    setEngineError(null);

    const oppColor: PieceColor = sideToMove === 'w' ? 'b' : 'w';
    const botColor: PieceColor = settings.playerColor === 'white' ? 'b' : 'w';
    const isBotTurnNow =
      settings.gameMode === 'play_bot' &&
      !isEditorMode &&
      !gameStatus.isGameOver &&
      !puzzleSession &&
      sideToMove === botColor;

    const isPuzzleUnsolved = Boolean(puzzleSession && puzzleSession.status !== 'solved');
    // Keep single-worker analysis live when viewing Settings (tools) or Openings with arrows on,
    // so toggling optimization modes never kills or hides arrows on the visible board.
    const isNonBoardTab =
      activeTab === 'profile' ||
      activeTab === 'library' ||
      activeTab === 'puzzles' ||
      (!settings.showArrows && (activeTab === 'openings' || activeTab === 'tools'));
    const isCasualHiddenPlay =
      settings.gameMode === 'play_bot' &&
      !settings.showArrows &&
      ((isMobile && !mobilePanelOpen) || (!isMobile && sidebarCollapsed));
    const shouldPauseForView = isNonBoardTab || isPuzzleUnsolved || isCasualHiddenPlay;

    if (
      isEditorMode ||
      !isPageVisible ||
      !settings.engineEnabled ||
      isReviewing ||
      isBotTurnNow ||
      shouldPauseForView
    ) {
      primary.stop();
      secondaryWorkerRef.current?.stop();
      setActiveAnalysis((prev) => {
        const sameFen = prev.fen === currentFen;
        return {
          ...prev,
          color: sideToMove,
          fen: currentFen,
          // Never keep stale lines from a different FEN (prevents invalid-arrow rejection/flicker)
          lines: sameFen ? prev.lines : EMPTY_ENGINE_LINES,
          targetDepth: settings.engineDepth,
          status: isEditorMode || isReviewing || !settings.engineEnabled || shouldPauseForView ? 'idle' : prev.status,
          isSearching: false,
          unavailableReason: isEditorMode
            ? 'Finish board setup to run engine.'
            : isReviewing
              ? 'Paused during Game Review…'
              : isBotTurnNow
                ? 'Opponent is thinking…'
                : isPuzzleUnsolved
                  ? 'Paused while solving puzzle.'
                  : isNonBoardTab
                    ? 'Paused to save battery on this view.'
                    : !isPageVisible
                      ? 'Paused in background'
                      : undefined,
        };
      });
      setOpponentAnalysis((prev) => {
        const sameFen = prev.fen === currentFen;
        return {
          ...prev,
          color: oppColor,
          fen: currentFen,
          lines: sameFen ? prev.lines : EMPTY_ENGINE_LINES,
          targetDepth: settings.engineDepth,
          status: 'idle',
          isSearching: false,
          unavailableReason: isEditorMode ? 'Finish board setup to run engine.' : undefined,
        };
      });
      return;
    }

    if (gameStatus.isGameOver) {
      primary.stop();
      secondaryWorkerRef.current?.stop();
      setActiveAnalysis({
        color: sideToMove,
        fen: currentFen,
        depth: 0,
        seldepth: 0,
        targetDepth: settings.engineDepth,
        nodes: 0,
        nps: 0,
        elapsedMs: 0,
        status: 'idle',
        isSearching: false,
        unavailableReason: gameStatus.label,
        lines: [],
      });
      setOpponentAnalysis({
        color: oppColor,
        fen: currentFen,
        depth: 0,
        seldepth: 0,
        targetDepth: settings.engineDepth,
        nodes: 0,
        nps: 0,
        elapsedMs: 0,
        status: 'idle',
        isSearching: false,
        unavailableReason: gameStatus.label,
        lines: [],
      });
      return;
    }

    const requestedEffectiveDepth =
      settings.adaptiveDepth && gameStatus.inCheck
        ? Math.min(30, settings.engineDepth + 2)
        : Math.max(1, Math.min(30, settings.engineDepth));
    const effectiveDepth = Math.min(requestedEffectiveDepth, perfBudget.maxLiveDepth);

    const secondaryDepth = Math.min(effectiveDepth, 12);
    const secondaryMultiPv =
      settings.opponentEvalMode === 'responses'
        ? 1
        : Math.min(perfBudget.maxLiveMultiPv, Math.max(1, settings.multiPv));

    let secondaryDebounceTimer: number | null = null;
    const launchOpponentSearch = (topMoveUci?: string) => {
      // Single-worker thermal guard: NEVER run a concurrent 2nd WASM engine on phones/eco/warm/low-battery!
      if (!perfBudget.allowSecondaryWorker) {
        secondaryWorkerRef.current?.stop();
        lastOpponentTargetFenRef.current = null;
        setOpponentAnalysis({
          color: oppColor,
          fen: currentFen,
          depth: 0,
          seldepth: 0,
          targetDepth: secondaryDepth,
          nodes: 0,
          nps: 0,
          elapsedMs: 0,
          status: 'idle',
          isSearching: false,
          unavailableReason: 'Paused by Thermal Guard (1 worker active to keep device cool).',
          lines: [],
        });
        return;
      }
      const target = buildOpponentFen(currentFen, settings.opponentEvalMode, topMoveUci);
      if (!target.fen) {
        secondaryWorkerRef.current?.stop();
        lastOpponentTargetFenRef.current = null;
        setOpponentAnalysis({
          color: oppColor,
          fen: currentFen,
          depth: 0,
          seldepth: 0,
          targetDepth: secondaryDepth,
          nodes: 0,
          nps: 0,
          elapsedMs: 0,
          status: 'idle',
          isSearching: false,
          unavailableReason: target.reason || 'Unavailable for this position.',
          lines: [],
        });
        return;
      }
      if (lastOpponentTargetFenRef.current === target.fen) return;
      lastOpponentTargetFenRef.current = target.fen;
      const targetFen = target.fen;
      const secondary = getSecondaryWorker();

      setOpponentAnalysis({
        color: oppColor,
        fen: targetFen,
        depth: 0,
        seldepth: 0,
        targetDepth: secondaryDepth,
        nodes: 0,
        nps: 0,
        elapsedMs: 0,
        status: 'searching',
        isSearching: true,
        lines: [],
      });

      secondary.analyze({
        fen: targetFen,
        depth: secondaryDepth,
        infinite: false,
        multiPv: secondaryMultiPv,
        hashMb: Math.min(32, effectiveHashMb),
        showWdl: false,
        limitStrength: false,
        skillLevel: 20,
        throttleMs: Math.max(120, engineThrottleMs),
        onUpdate: (lines, depth, seldepth, nodes, nps, elapsedMs, status, fen) => {
          if (fen !== lastOpponentTargetFenRef.current) return;
          setOpponentAnalysis({
            color: oppColor,
            fen,
            depth,
            seldepth,
            targetDepth: secondaryDepth,
            nodes,
            nps,
            elapsedMs,
            status,
            isSearching: status === 'searching',
            lines,
          });
        },
        onError: (err) => setEngineError(err),
      });
    };

    const triggerOpponentSearch = (topMoveUci?: string) => {
      if (secondaryDebounceTimer !== null) {
        window.clearTimeout(secondaryDebounceTimer);
      }
      secondaryDebounceTimer = window.setTimeout(() => {
        secondaryDebounceTimer = null;
        launchOpponentSearch(topMoveUci);
      }, 220);
    };

    // Preserve existing lines for the exact same FEN to eliminate arrow flicker on non-move effect re-runs
    setActiveAnalysis((prev) =>
      prev.fen === currentFen && prev.lines.length > 0
        ? { ...prev, targetDepth: effectiveDepth, status: 'searching', isSearching: true }
        : {
            color: sideToMove,
            fen: currentFen,
            depth: 0,
            seldepth: 0,
            targetDepth: effectiveDepth,
            nodes: 0,
            nps: 0,
            elapsedMs: 0,
            status: 'searching',
            isSearching: true,
            lines: [],
          }
    );

    if (settings.opponentEvalMode === 'threats') {
      triggerOpponentSearch();
    } else {
      setOpponentAnalysis({
        color: oppColor,
        fen: currentFen,
        depth: 0,
        seldepth: 0,
        targetDepth: secondaryDepth,
        nodes: 0,
        nps: 0,
        elapsedMs: 0,
        status: 'searching',
        isSearching: true,
        lines: [],
      });
    }

    const analysisEloCfg =
      enginePersona === 'stockfish' && engineEloLimit > 0 && engineEloLimit < 3200
        ? eloToStockfishConfig(engineEloLimit)
        : null;
    const analysisStyleProfile = getPersonalitySearchProfile({
      style: engineStyle,
      elo: engineEloLimit > 0 ? engineEloLimit : 3200,
      ply: currentPly,
      isEndgame: moves.length > 0 && currentPly >= 36,
      inCheck: gameStatus.inCheck,
      baseMultiPv: settings.multiPv,
      baseBookMaxPly: 10,
    });
    const desiredAnalysisMultiPv =
      enginePersona === 'human'
        ? 5
        : engineStyle !== 'universal'
          ? Math.max(4, settings.multiPv, analysisStyleProfile.multiPv)
          : settings.multiPv;
    const effectiveLiveMultiPv = isPowerSaverActive
      ? Math.min(
          enginePersona === 'human' ? 4 : engineStyle !== 'universal' ? 3 : perfBudget.maxLiveMultiPv,
          Math.max(enginePersona === 'human' ? 4 : engineStyle !== 'universal' ? 3 : 2, settings.multiPv)
        )
      : Math.max(perfBudget.maxLiveMultiPv, desiredAnalysisMultiPv);

    primary.analyze({
      fen: currentFen,
      depth: effectiveDepth,
      infinite: settings.engineInfinite,
      movetimeMs: settings.engineMoveTimeMs || undefined,
      multiPv: effectiveLiveMultiPv,
      hashMb: effectiveHashMb,
      showWdl: settings.showWdl,
      limitStrength: analysisEloCfg ? analysisEloCfg.limitStrength : false,
      elo: analysisEloCfg?.limitStrength ? analysisEloCfg.uciElo : undefined,
      skillLevel: analysisEloCfg ? analysisEloCfg.skillLevel : 20,
      throttleMs: engineThrottleMs,
      allowCacheSeed: !analysisEloCfg,
      onUpdate: (lines, depth, seldepth, nodes, nps, elapsedMs, status, fen) => {
        if (fen !== currentFen) return;
        const isSearching = status === 'searching';
        setActiveAnalysis({
          color: sideToMove,
          fen,
          depth,
          seldepth,
          targetDepth: effectiveDepth,
          nodes,
          nps,
          elapsedMs,
          status,
          isSearching,
          lines,
        });

        // Cache live real Stockfish evaluation at milestone depths to prevent Map-clone churn on mobile
        const isEvalMilestone =
          !isSearching ||
          depth === 6 ||
          depth === 8 ||
          depth === 10 ||
          depth >= 12;
        if (!analysisEloCfg && lines.length > 0 && depth >= 6 && isEvalMilestone) {
          const top = lines[0];
          const second = lines[1];
          setRealEvalsByPly((prev) => {
            const existing = prev.get(currentPly);
            if (
              existing &&
              existing.fen === fen &&
              (existing.depth > depth ||
                (existing.depth === depth &&
                  existing.scoreWhite === top.scoreWhite &&
                  existing.bestMoveUci === top.bestMoveUci))
            ) {
              return prev;
            }
            const next = new Map(prev);
            next.set(currentPly, {
              ply: currentPly,
              fen,
              scoreType: top.scoreType,
              scoreWhite: top.scoreWhite,
              bestMoveUci: top.bestMoveUci,
              bestMoveSan: top.bestMoveSan,
              secondBestScoreType: second?.scoreType,
              secondBestScoreWhite: second?.scoreWhite,
              secondBestMoveSan: second?.bestMoveSan,
              depth,
              seldepth,
              nodes,
              pvSan: top.pvMoves.map((p) => p.san),
              pvUci: top.pvUci,
              confidence: depth >= 14 ? 'high' : depth >= 10 ? 'medium' : 'low',
            });
            return next;
          });
        }

        if (
          settings.opponentEvalMode === 'responses' &&
          lines.length > 0 &&
          (!isSearching || depth >= Math.min(8, effectiveDepth))
        ) {
          const targetMoveUci =
            enginePersona === 'stockfish' && engineStyle !== 'universal'
              ? rankAnalysisLinesByStyle({
                  fen,
                  candidates: lines,
                  style: engineStyle,
                  elo: engineEloLimit,
                  ply: currentPly,
                }).lines[0]?.bestMoveUci ?? lines[0].bestMoveUci
              : lines[0].bestMoveUci;
          triggerOpponentSearch(targetMoveUci);
        }
      },
      onError: (err) => setEngineError(err),
    });

    return () => {
      if (secondaryDebounceTimer !== null) {
        window.clearTimeout(secondaryDebounceTimer);
      }
    };
  }, [
    currentFen,
    currentPly,
    sideToMove,
    activeTab,
    isMobile,
    mobilePanelOpen,
    sidebarCollapsed,
    isEditorMode,
    isPageVisible,
    isPowerSaverActive,
    effectiveHashMb,
    engineThrottleMs,
    perfBudget.maxLiveDepth,
    perfBudget.maxLiveMultiPv,
    perfBudget.allowSecondaryWorker,
    isReviewing,
    gameStatus.isGameOver,
    gameStatus.inCheck,
    gameStatus.label,
    moves.length,
    settings.gameMode,
    settings.playerColor,
    settings.engineEnabled,
    settings.engineDepth,
    settings.engineInfinite,
    settings.engineMoveTimeMs,
    settings.adaptiveDepth,
    settings.multiPv,
    settings.showWdl,
    settings.showArrows,
    settings.opponentEvalMode,
    enginePersona,
    engineStyle,
    engineEloLimit,
    puzzleSession,
    getSecondaryWorker,
  ]);

  const handlePlayUciSequence = useCallback(
    (uciMoves: string[], flipTurnFirst = false) => {
      if (isEditorMode || uciMoves.length === 0) return;
      try {
        let startFen = currentFen;
        let baseMoves = moves.slice(0, currentPly);
        let nextInitialFen = initialFen;

        if (flipTurnFirst) {
          const flipped = buildOpponentFen(currentFen, 'threats');
          if (!flipped.fen) return;
          startFen = flipped.fen;
          baseMoves = [];
          nextInitialFen = flipped.fen;
        }

        const chess = new Chess(startFen);
        const added: MoveRecord[] = [];
        for (let i = 0; i < uciMoves.length; i++) {
          const uci = uciMoves[i];
          const fenBefore = chess.fen();
          const from = uci.slice(0, 2);
          const to = uci.slice(2, 4);
          const promotion = uci.length > 4 ? (uci[4] as PieceType) : undefined;
          const m = chess.move({ from, to, promotion });
          if (!m) break;
          added.push({
            ply: baseMoves.length + added.length + 1,
            san: m.san,
            uci: `${m.from}${m.to}${m.promotion ?? ''}`,
            from: m.from,
            to: m.to,
            color: m.color,
            fenBefore,
            fenAfter: chess.fen(),
            captured: m.captured,
            promotion: m.promotion,
            flags: m.flags,
          });
        }

        if (added.length === 0) return;
        const allMoves = [...baseMoves, ...added];
        commitSnapshot(nextInitialFen, allMoves, allMoves.length);

        if (settings.soundEnabled) {
          const last = added[added.length - 1];
          if (chess.isCheckmate()) {
            playChessSound('checkmate');
          }
          else if (chess.isDraw() || chess.isStalemate() || chess.isInsufficientMaterial()) playChessSound('game_end');
          else if (chess.isCheck()) playChessSound('check');
          else if (last.promotion) playChessSound('promote');
          else if (last.flags.includes('k') || last.flags.includes('q')) playChessSound('castle');
          else if (last.captured) playChessSound('capture');
          else playChessSound('move');
        }
      } catch {
        // Ignore
      }
    },
    [isEditorMode, currentFen, moves, currentPly, initialFen, commitSnapshot, settings.soundEnabled]
  );

  const resetClockToCurrentPreset = useCallback(
    (startColor: PieceColor = 'w') => {
      const preset = getTimeControlPreset(settings.timeControl);
      lastClockTickRef.current = null;
      setClockState({
        whiteMs: preset.baseMs,
        blackMs: preset.baseMs,
        incrementMs: preset.incrementMs,
        running: false,
        activeColor: startColor,
        flaggedColor: null,
      });
    },
    [settings.timeControl]
  );

  const handlePlayOpening = useCallback(
    (sanMoves: string[], upToPly?: number) => {
      try {
        setPuzzleSession(null);
        setIsEditorMode(false);
        setEditorError(null);
        setReviewReport(null);
        setRealEvalsByPly(new Map());
        const allMoves = buildMoveHistoryFromSanList(sanMoves, START_FEN);
        const targetPly =
          typeof upToPly === 'number'
            ? Math.max(0, Math.min(allMoves.length, upToPly))
            : allMoves.length;
        commitSnapshot(START_FEN, allMoves, targetPly);
        resetClockToCurrentPreset(targetPly % 2 === 1 ? 'b' : 'w');
        if (settings.soundEnabled) playChessSound('move');
      } catch {
        // Fallback
      }
    },
    [commitSnapshot, resetClockToCurrentPreset, settings.soundEnabled]
  );

  const handleGoToPly = useCallback(
    (ply: number) => {
      const clamped = Math.max(0, Math.min(moves.length, ply));
      setCurrentPly(clamped);
    },
    [moves.length]
  );

  const handleUndo = useCallback(() => {
    if (undoStack.length > 0) {
      const prev = undoStack[undoStack.length - 1];
      setUndoStack((s) => s.slice(0, -1));
      setRedoStack((s) => [...s, { initialFen, moves, currentPly }]);
      setInitialFen(prev.initialFen);
      setMoves(prev.moves);
      setCurrentPly(prev.currentPly);
      return;
    }
    if (currentPly > 0) {
      setCurrentPly((p) => Math.max(0, p - 1));
    }
  }, [undoStack, initialFen, moves, currentPly]);

  const handleRedo = useCallback(() => {
    if (redoStack.length > 0) {
      const next = redoStack[redoStack.length - 1];
      setRedoStack((s) => s.slice(0, -1));
      setUndoStack((s) => [...s, { initialFen, moves, currentPly }]);
      setInitialFen(next.initialFen);
      setMoves(next.moves);
      setCurrentPly(next.currentPly);
      return;
    }
    if (currentPly < moves.length) {
      setCurrentPly((p) => Math.min(moves.length, p + 1));
    }
  }, [redoStack, initialFen, moves, currentPly]);

  const handleRestart = useCallback(() => {
    setPuzzleSession(null);
    setIsEditorMode(false);
    setEditorError(null);
    setReviewReport(null);
    setRealEvalsByPly(new Map());
    setBotLastReasoning(null);
    lastAutoSavedPgnRef.current = null;
    gameStartedAtRef.current = Date.now();
    const startFen = settings.gameVariant === 'chess960' ? generateChess960Fen() : START_FEN;
    commitSnapshot(startFen, [], 0);
    resetClockToCurrentPreset('w');
    if (settings.soundEnabled) playChessSound('game_start');
  }, [commitSnapshot, resetClockToCurrentPreset, settings.soundEnabled, settings.gameVariant]);

  const handleStartConfiguredMatch = useCallback(
    (config: {
      botStyle: BotPlayingStyle;
      botElo: number;
      playerColor: 'white' | 'black';
      timeControl: TimeControlId;
      gameVariant: GameVariant;
      humanBotEnabled: boolean;
      mode: 'play_bot' | 'analysis';
    }) => {
      updateSettings({
        botStyle: config.botStyle,
        botElo: config.botElo,
        playerColor: config.playerColor,
        orientation: config.playerColor,
        timeControl: config.timeControl,
        gameVariant: config.gameVariant,
        humanBotEnabled: config.humanBotEnabled,
        gameMode: config.mode,
      });
      setPuzzleSession(null);
      setIsEditorMode(false);
      setEditorError(null);
      setReviewReport(null);
      setRealEvalsByPly(new Map());
      setBotLastReasoning(null);
      lastAutoSavedPgnRef.current = null;
      gameStartedAtRef.current = Date.now();
      const startFen = config.gameVariant === 'chess960' ? generateChess960Fen() : START_FEN;
      commitSnapshot(startFen, [], 0);
      const preset = getTimeControlPreset(config.timeControl);
      lastClockTickRef.current = null;
      setClockState({
        whiteMs: preset.baseMs,
        blackMs: preset.baseMs,
        incrementMs: preset.incrementMs,
        running: false,
        activeColor: 'w',
        flaggedColor: null,
      });
      setNewGameModalOpen(false);
      if (config.mode === 'play_bot') {
        setActiveTab('play');
      }
      if (settings.soundEnabled) playChessSound('game_start');
    },
    [commitSnapshot, settings.soundEnabled, updateSettings]
  );

  const handleFlipBoard = useCallback(() => {
    updateSettings({
      orientation: settings.orientation === 'white' ? 'black' : 'white',
    });
  }, [settings.orientation, updateSettings]);

  const handleCancelReview = useCallback(() => {
    reviewCancelledRef.current = true;
    reviewWorkerRef.current?.stop();
    setIsReviewing(false);
    setReviewProgress(null);
  }, []);

  const handleClearHash = useCallback(() => {
    primaryWorkerRef.current?.clearHash();
    secondaryWorkerRef.current?.clearHash();
    botWorkerRef.current?.clearHash();
    reviewWorkerRef.current?.clearHash();
  }, []);

  // Genuine Stockfish WASM Game Review evaluating every ply with MultiPV 2 + LRU cache
  const handleRunGameReview = useCallback(async () => {
    if (moves.length === 0 || isReviewing) return;
    const reviewer = getReviewWorker();

    reviewCancelledRef.current = false;
    setActiveTab('review');
    setIsReviewing(true);
    setReviewProgress({ current: 0, total: moves.length + 1 });

    // Pause live engines while reviewing to dedicate full CPU speed
    primaryWorkerRef.current?.stop();
    secondaryWorkerRef.current?.stop();

    const fens: string[] = [initialFen, ...moves.map((m) => m.fenAfter)];
    const evalMap = new Map<number, RealMoveEval>();

    for (let ply = 0; ply < fens.length; ply++) {
      if (reviewCancelledRef.current) break;
      setReviewProgress({ current: ply, total: fens.length });

      let legalMovesCount = 20;
      let ch: Chess | null = null;
      try {
        ch = new Chess(fens[ply]);
        legalMovesCount = ch.moves().length;
      } catch {
        // ignore
      }

      if (legalMovesCount === 0 && ch) {
        try {
          const scoreWhite = ch.isCheckmate() ? (ch.turn() === 'w' ? -1 : 1) : 0;
          evalMap.set(ply, {
            ply,
            scoreType: ch.isCheckmate() ? 'mate' : 'cp',
            scoreWhite,
            depth: reviewDepth,
            confidence: 'high',
            legalMovesCount: 0,
          });
        } catch {
          // ignore
        }
        continue;
      }

      const res = await reviewer.evaluateOnce(fens[ply], {
        depth: reviewDepth,
        multiPv: 2,
        hashMb: effectiveHashMb,
        throttleMs: engineThrottleMs,
      });

      if (reviewCancelledRef.current) break;

      if (res) {
        evalMap.set(ply, {
          ply,
          fen: fens[ply],
          scoreType: res.scoreType,
          scoreWhite: res.scoreWhite,
          bestMoveUci: res.bestMoveUci,
          bestMoveSan: res.bestMoveSan,
          secondBestScoreType: res.secondBestScoreType,
          secondBestScoreWhite: res.secondBestScoreWhite,
          secondBestMoveSan: res.secondBestMoveSan,
          depth: res.depth,
          nodes: res.nodes,
          confidence: res.confidence,
          isUnstable: res.isUnstable,
          pvSan: res.pvSan,
          pvUci: res.pvUci,
          legalMovesCount,
        });
      }
    }

    if (!reviewCancelledRef.current && evalMap.size > 0) {
      setRealEvalsByPly(evalMap);
      const report = buildGameReviewReport(moves, evalMap, reviewDepth);
      setReviewReport(report);
      // Sync completed review metrics into matching saved game (for Dashboard 2.0)
      const pgn = buildPgnFromMoves(moves, initialFen);
      const combinedCounts: Record<string, number> = {};
      for (const k of Object.keys(report.whiteStats) as Array<keyof typeof report.whiteStats>) {
        combinedCounts[k] = (report.whiteStats[k] ?? 0) + (report.blackStats[k] ?? 0);
      }
      const phase =
        settings.gameMode === 'play_bot' && settings.playerColor === 'black'
          ? report.blackPhaseAccuracy
          : report.whitePhaseAccuracy;
      setSavedGames((prev) =>
        prev.map((g) =>
          g.pgn === pgn
            ? {
                ...g,
                whiteAccuracy: report.whiteAccuracy,
                blackAccuracy: report.blackAccuracy,
                blunders: (report.whiteStats.blunder ?? 0) + (report.blackStats.blunder ?? 0),
                classificationCounts: combinedCounts,
                reviewAccuracyPhase: {
                  opening: phase.opening,
                  middlegame: phase.middlegame,
                  endgame: phase.endgame,
                },
                reviewDepth: report.depthUsed,
              }
            : g
        )
      );
    }

    setIsReviewing(false);
    setReviewProgress(null);
  }, [moves, initialFen, isReviewing, reviewDepth, settings.hashMb, getReviewWorker]);

  // Real Stockfish Eval History for EvalGraph (uses actual evaluated plies; never fabricates captured deltas!)
  const evalHistory = useMemo(() => {
    const list: number[] = [];
    let lastKnown = 20;
    for (let ply = 0; ply <= moves.length; ply++) {
      const ev = realEvalsByPly.get(ply);
      if (ev) {
        const cp =
          ev.scoreType === 'mate'
            ? ev.scoreWhite > 0
              ? 900
              : -900
            : Math.max(-900, Math.min(900, ev.scoreWhite));
        lastKnown = cp;
      }
      list.push(lastKnown);
    }
    return list;
  }, [moves.length, realEvalsByPly]);

  // FEN & Editor Handlers
  const handleLoadFen = useCallback(
    (fen: string): { ok: boolean; error?: string } => {
      const validation = validateFen(fen);
      if (!validation.ok) {
        return { ok: false, error: validation.error || 'Invalid FEN position.' };
      }
      try {
        const chess = new Chess(fen);
        setPuzzleSession(null);
        setIsEditorMode(false);
        setEditorError(null);
        setReviewReport(null);
        setRealEvalsByPly(new Map());
        commitSnapshot(chess.fen(), [], 0);
        resetClockToCurrentPreset(chess.turn());
        return { ok: true };
      } catch (err) {
        return { ok: false, error: err instanceof Error ? err.message : 'Unable to parse FEN.' };
      }
    },
    [commitSnapshot, resetClockToCurrentPreset]
  );

  const handleImportPgn = useCallback(
    (pgn: string): { ok: boolean; error?: string } => {
      if (!pgn.trim()) return { ok: false, error: 'Please paste or upload a PGN first.' };
      try {
        const chess = new Chess();
        chess.loadPgn(pgn);
        const headers = chess.getHeaders();
        const startFen = headers.FEN && validateFen(headers.FEN).ok ? headers.FEN : START_FEN;
        const sanList = chess.history();
        const builtMoves = buildMoveHistoryFromSanList(sanList, startFen);
        setPuzzleSession(null);
        setIsEditorMode(false);
        setEditorError(null);
        setReviewReport(null);
        setRealEvalsByPly(new Map());
        commitSnapshot(startFen, builtMoves, builtMoves.length);
        resetClockToCurrentPreset(chess.turn());
        return { ok: true };
      } catch (err) {
        return {
          ok: false,
          error: err instanceof Error ? err.message : 'Malformed PGN notation.',
        };
      }
    },
    [commitSnapshot, resetClockToCurrentPreset]
  );

  // Puzzle Controls
  const handleStartPuzzle = useCallback(
    (puzzle: PuzzleItem) => {
      if (puzzleReplyTimerRef.current !== null) {
        window.clearTimeout(puzzleReplyTimerRef.current);
      }
      setIsEditorMode(false);
      setEditorError(null);
      setReviewReport(null);
      setRealEvalsByPly(new Map());
      setActiveTab('puzzles');
      const turn: 'white' | 'black' = puzzle.fen.split(' ')[1] === 'b' ? 'black' : 'white';
      updateSettings({ orientation: turn });
      commitSnapshot(puzzle.fen, [], 0);
      setPuzzleSession({
        puzzle,
        stepIndex: 0,
        status: 'solving',
        hintShown: false,
        attempts: 0,
        startedAt: Date.now(),
      });
    },
    [commitSnapshot, updateSettings]
  );

  const handleRevealPuzzleSolution = useCallback(() => {
    if (!puzzleSession) return;
    if (puzzleSession.status !== 'solved' && puzzleSession.attempts === 0) {
      applyPuzzleResult(puzzleSession.puzzle, false, puzzleSession.startedAt);
    }
    const ucis = puzzleSession.puzzle.solutionUci.slice(puzzleSession.stepIndex);
    if (ucis.length > 0) {
      handlePlayUciSequence(ucis);
    }
    setPuzzleSession((prev) => (prev ? { ...prev, status: 'solved', hintShown: true } : null));
  }, [puzzleSession, handlePlayUciSequence, applyPuzzleResult]);

  const handleToggleSavePuzzle = useCallback((puzzleId: string) => {
    setPuzzleProgress((prev) => ({
      ...prev,
      savedIds: prev.savedIds.includes(puzzleId)
        ? prev.savedIds.filter((id) => id !== puzzleId)
        : [...prev.savedIds, puzzleId],
    }));
  }, []);

  // Library / History Handlers
  const handleSaveCurrentGame = useCallback(
    (title: string, result: SavedGame['result']) => {
      const pgn = buildPgnFromMoves(moves, initialFen);
      const item: SavedGame = {
        id: `game-${Date.now()}`,
        title,
        white: settings.gameMode === 'play_bot' && settings.playerColor === 'black' ? `Bot (${settings.botElo})` : 'White',
        black: settings.gameMode === 'play_bot' && settings.playerColor === 'white' ? `Bot (${settings.botElo})` : 'Black',
        result,
        date: new Date().toISOString().slice(0, 10),
        eco: currentOpening?.eco,
        openingName: currentOpening?.name,
        pgn,
        initialFen,
        movesCount: moves.length,
        whiteAccuracy: reviewReport?.whiteAccuracy,
        blackAccuracy: reviewReport?.blackAccuracy,
        blunders:
          (reviewReport?.whiteStats.blunder ?? 0) + (reviewReport?.blackStats.blunder ?? 0),
        tags: currentOpening ? [currentOpening.openingGroup] : [],
        createdAt: Date.now(),
        opponentElo: settings.gameMode === 'play_bot' ? settings.botElo : undefined,
      };
      setSavedGames((prev) => [item, ...prev]);
    },
    [moves, initialFen, settings.gameMode, settings.playerColor, settings.botElo, currentOpening, reviewReport]
  );

  const handleToggleFavoriteGame = useCallback((id: string) => {
    setSavedGames((prev) =>
      prev.map((g) => (g.id === id ? { ...g, favorite: !g.favorite } : g))
    );
  }, []);

  const handleUpdateGameNotes = useCallback((id: string, notes: string) => {
    setSavedGames((prev) =>
      prev.map((g) => (g.id === id ? { ...g, notes } : g))
    );
  }, []);

  // Auto-save completed games & apply deduplicated Elo rating update for bot games
  useEffect(() => {
    if (!gameStatus.isGameOver || isEditorMode || moves.length < 4 || puzzleSession) return;
    const pgn = buildPgnFromMoves(moves, initialFen);
    if (!pgn || lastAutoSavedPgnRef.current === pgn) return;
    lastAutoSavedPgnRef.current = pgn;

    let result: SavedGame['result'] = '1/2-1/2';
    if (gameStatus.label.includes('White wins')) result = '1-0';
    else if (gameStatus.label.includes('Black wins')) result = '0-1';

    let endReason: SavedGame['endReason'] = 'unknown';
    if (gameStatus.label.includes('Checkmate')) endReason = 'checkmate';
    else if (gameStatus.label.includes('Time Out')) endReason = 'timeout';
    else if (gameStatus.label.includes('Stalemate')) endReason = 'stalemate';
    else if (gameStatus.label.includes('Draw')) endReason = 'draw';

    const playerSide: PieceColor = settings.playerColor === 'black' ? 'b' : 'w';
    const isBotGame = settings.gameMode === 'play_bot';
    const ratingCategory = mapTimeControlToRatingCategory(settings.timeControl);
    const durationSec = Math.max(1, Math.round((Date.now() - gameStartedAtRef.current) / 1000));
    const gameId = `auto-${Date.now()}`;

    let appliedDelta: number | undefined;
    if (isBotGame && (result === '1-0' || result === '0-1' || result === '1/2-1/2')) {
      const score: 0 | 0.5 | 1 =
        result === '1/2-1/2'
          ? 0.5
          : (result === '1-0' && playerSide === 'w') || (result === '0-1' && playerSide === 'b')
            ? 1
            : 0;
      const update = applyCompletedGameToProfile({
        profile: playerProfile,
        gameKey: pgn,
        gameId,
        category: ratingCategory,
        opponentElo: settings.botElo,
        score,
      });
      if (update.applied) {
        appliedDelta = update.delta;
        setPlayerProfile(update.profile);
      }
    }

    const title = currentOpening
      ? `${currentOpening.name} (${result})`
      : `${isBotGame ? `vs Bot ${settings.botElo}` : 'Game'} (${result})`;
    const combinedCounts: Record<string, number> | undefined = reviewReport
      ? (Object.keys(reviewReport.whiteStats) as Array<keyof typeof reviewReport.whiteStats>).reduce(
          (acc, k) => {
            acc[k] = (reviewReport.whiteStats[k] ?? 0) + (reviewReport.blackStats[k] ?? 0);
            return acc;
          },
          {} as Record<string, number>
        )
      : undefined;

    setSavedGames((prev) => {
      if (prev.some((g) => g.pgn === pgn)) return prev;
      const item: SavedGame = {
        id: gameId,
        title,
        white: isBotGame && playerSide === 'b' ? `Bot (${settings.botElo})` : isBotGame ? playerProfile.username : 'White',
        black: isBotGame && playerSide === 'w' ? `Bot (${settings.botElo})` : isBotGame ? playerProfile.username : 'Black',
        result,
        date: new Date().toISOString().slice(0, 10),
        eco: currentOpening?.eco,
        openingName: currentOpening?.name,
        pgn,
        initialFen,
        movesCount: moves.length,
        whiteAccuracy: reviewReport?.whiteAccuracy,
        blackAccuracy: reviewReport?.blackAccuracy,
        blunders: (reviewReport?.whiteStats.blunder ?? 0) + (reviewReport?.blackStats.blunder ?? 0),
        tags: ['auto-saved', ...(currentOpening ? [currentOpening.openingGroup] : [])],
        createdAt: Date.now(),
        opponentElo: isBotGame ? settings.botElo : undefined,
        playerSide: isBotGame ? playerSide : 'both',
        durationSec,
        endReason,
        ratingCategory: isBotGame ? ratingCategory : undefined,
        ratingDelta: appliedDelta,
        classificationCounts: combinedCounts,
      };
      return [item, ...prev];
    });
  }, [
    gameStatus.isGameOver,
    gameStatus.label,
    isEditorMode,
    moves,
    initialFen,
    puzzleSession,
    currentOpening,
    settings.gameMode,
    settings.playerColor,
    settings.botElo,
    settings.timeControl,
    playerProfile,
    reviewReport,
  ]);

  const handleSaveFavoritePosition = useCallback(
    (label: string) => {
      const item: FavoritePosition = {
        id: `fav-${Date.now()}`,
        label,
        fen: currentFen,
        openingName: currentOpening?.name,
        createdAt: Date.now(),
      };
      setFavoritePositions((prev) => [item, ...prev]);
    },
    [currentFen, currentOpening]
  );

  const handleEnterEditorMode = useCallback(
    (enable: boolean, clearEmpty = false) => {
      if (!enable) {
        setIsEditorMode(false);
        setEditorError(null);
        return;
      }
      const baseFen = clearEmpty ? '8/8/8/8/8/8/8/8 w - - 0 1' : currentFen;
      setEditorFen(baseFen);
      setEditorTurn(baseFen.split(' ')[1] === 'b' ? 'b' : 'w');
      setEditorError(null);
      setIsEditorMode(true);
    },
    [currentFen]
  );

  const handleClearBoardEmpty = useCallback(() => {
    setEditorFen('8/8/8/8/8/8/8/8 w - - 0 1');
    setEditorTurn('w');
    setEditorError(null);
    setIsEditorMode(true);
    setActiveTab('tools');
  }, []);

  const handleEditorSquareClick = useCallback(
    (sq: string) => {
      try {
        const chess = new Chess();
        chess.load(editorFen, { skipValidation: true });
        if (editorBrush === 'erase') {
          chess.remove(sq as Square);
        } else {
          const existing = chess.get(sq as Square);
          if (
            existing &&
            existing.color === editorBrush.color &&
            existing.type === editorBrush.type
          ) {
            chess.remove(sq as Square);
          } else {
            chess.put({ color: editorBrush.color, type: editorBrush.type }, sq as Square);
          }
        }
        const parts = chess.fen().split(' ');
        parts[1] = editorTurn;
        setEditorFen(parts.join(' '));
        setEditorError(null);
      } catch {
        setEditorError('Could not update square.');
      }
    },
    [editorFen, editorBrush, editorTurn]
  );

  const handleSetEditorTurn = useCallback(
    (color: PieceColor) => {
      setEditorTurn(color);
      const parts = editorFen.split(' ');
      if (parts.length >= 2) {
        parts[1] = color;
        setEditorFen(parts.join(' '));
      }
    },
    [editorFen]
  );

  const handleApplyEditorBoard = useCallback(() => {
    const parts = editorFen.split(' ');
    parts[1] = editorTurn;
    const candidate = parts.join(' ');
    const check = validateFen(candidate);
    if (!check.ok) {
      setEditorError(check.error || 'Position requires exactly one White King and one Black King.');
      return;
    }
    try {
      const chess = new Chess(candidate);
      setIsEditorMode(false);
      setEditorError(null);
      commitSnapshot(chess.fen(), [], 0);
      setActiveTab('analysis');
    } catch (err) {
      setEditorError(err instanceof Error ? err.message : 'Position is not legal for chess.');
    }
  }, [editorFen, editorTurn, commitSnapshot]);

  const sanHistoryAll = useMemo(() => moves.map((m) => m.san), [moves]);
  const legalCountCacheRef = useRef<Map<string, number>>(new Map());
  const pillClassCacheRef = useRef<Map<string, MoveClassification | null>>(new Map());

  const lastMove = currentPly > 0 ? moves[currentPly - 1] ?? null : null;
  const currentLastMoveClassification = useMemo(() => {
    if (currentPly <= 0 || moves.length === 0) return null;
    const lastM = moves[currentPly - 1];
    if (!lastM) return null;

    const reviewed = reviewReport?.reviewedMoves.find(
      (rm) => rm.ply === currentPly && rm.fenAfter === lastM.fenAfter
    );
    if (reviewed) return reviewed.classification;

    // 1) Genuine live Stockfish classification whenever both FEN-matched positions have real evals (depth >= 6)
    const evalBefore = realEvalsByPly.get(currentPly - 1);
    const evalAfter = realEvalsByPly.get(currentPly);
    if (
      evalBefore &&
      evalAfter &&
      (!evalBefore.fen || evalBefore.fen === lastM.fenBefore) &&
      (!evalAfter.fen || evalAfter.fen === lastM.fenAfter)
    ) {
      let legalMovesCount = legalCountCacheRef.current.get(lastM.fenBefore);
      if (legalMovesCount === undefined) {
        try {
          legalMovesCount = new Chess(lastM.fenBefore).moves().length;
          if (legalCountCacheRef.current.size >= 120) {
            const oldest = legalCountCacheRef.current.keys().next().value;
            if (oldest) legalCountCacheRef.current.delete(oldest);
          }
          legalCountCacheRef.current.set(lastM.fenBefore, legalMovesCount);
        } catch {
          legalMovesCount = undefined;
        }
      }
      const live = classifyEvaluatedMove({
        move: lastM,
        plyIndex: currentPly - 1,
        sanHistory: sanHistoryAll,
        evalBefore: { scoreType: evalBefore.scoreType, scoreWhite: evalBefore.scoreWhite },
        evalAfter: { scoreType: evalAfter.scoreType, scoreWhite: evalAfter.scoreWhite },
        bestMoveUci: evalBefore.bestMoveUci,
        bestMoveSan: evalBefore.bestMoveSan,
        secondBestScoreType: evalBefore.secondBestScoreType,
        secondBestScoreWhite: evalBefore.secondBestScoreWhite,
        pvSan: evalBefore.pvSan,
        legalMovesCount,
        searchDepth: Math.min(evalBefore.depth, evalAfter.depth),
      });
      return live.classification;
    }

    // 2) Verified opening book fallback while Stockfish evaluates
    const bookCheck = isMoveInBookOnly(sanHistoryAll, currentPly - 1, lastM.fenAfter);
    if (bookCheck.isBook) return 'book' as const;

    return null;
  }, [currentPly, moves, sanHistoryAll, reviewReport, realEvalsByPly]);

  // Zero-allocation FEN square piece lookup (avoids constructing new Chess() per move)
  const getPieceTypeFromFen = (fen: string, sq: string): PieceType => {
    const fileIdx = sq.charCodeAt(0) - 97;
    const rankNum = Number(sq[1]);
    if (fileIdx < 0 || fileIdx > 7 || rankNum < 1 || rankNum > 8) return 'p';
    const ranks = fen.split(' ')[0]?.split('/');
    const row = ranks?.[8 - rankNum];
    if (!row) return 'p';
    let col = 0;
    for (let i = 0; i < row.length; i++) {
      const ch = row[i];
      const d = Number(ch);
      if (d >= 1 && d <= 8) {
        col += d;
      } else {
        if (col === fileIdx) return ch.toLowerCase() as PieceType;
        col += 1;
      }
    }
    return 'p';
  };

  // Lazy PGN generation — only rebuilds full PGN when user opens Tools / Library / Profile
  const currentPgn = useMemo(() => {
    if (activeTab !== 'tools' && activeTab !== 'library' && activeTab !== 'profile') return '';
    return buildPgnFromMoves(moves, initialFen);
  }, [activeTab, moves, initialFen]);
  const material = useMemo(() => computeMaterialSummary(currentFen), [currentFen]);

  // Transform live Stockfish lines by active Analyze Engine mode (10 Stockfish modes or Human Engine)
  const styledAnalysisResult = useMemo(() => {
    const rawLines = activeAnalysis.fen === currentFen ? activeAnalysis.lines : EMPTY_ENGINE_LINES;
    if (enginePersona === 'human') {
      return {
        lines: rankHumanEngineLines({
          fen: currentFen,
          sanHistory: activeSanHistory,
          candidates: rawLines,
          level: humanLevel,
        }),
        topReasoning: '',
      };
    }
    return rankAnalysisLinesByStyle({
      fen: currentFen,
      candidates: rawLines,
      style: engineStyle,
      elo: engineEloLimit,
      ply: currentPly,
    });
  }, [
    enginePersona,
    activeAnalysis.fen,
    activeAnalysis.lines,
    currentFen,
    activeSanHistory,
    humanLevel,
    engineStyle,
    engineEloLimit,
    currentPly,
  ]);

  const displayedActiveAnalysis: SideAnalysis = useMemo(() => {
    if (enginePersona !== 'human' && engineStyle === 'universal' && (engineEloLimit === 0 || engineEloLimit >= 2800)) {
      return activeAnalysis;
    }
    return {
      ...activeAnalysis,
      fen: currentFen,
      lines: styledAnalysisResult.lines,
    };
  }, [enginePersona, engineStyle, engineEloLimit, activeAnalysis, currentFen, styledAnalysisResult.lines]);

  const displayedOpponentAnalysis: SideAnalysis = useMemo(() => {
    if (enginePersona !== 'human') return opponentAnalysis;
    return {
      ...opponentAnalysis,
      lines: rankHumanEngineLines({
        fen: opponentAnalysis.fen,
        sanHistory: [],
        candidates: opponentAnalysis.lines,
        level: humanLevel,
      }),
    };
  }, [enginePersona, opponentAnalysis, humanLevel]);

  // Cull humanSuggestion calculation when not needed (eliminates full legal-move generation lag on every move!)
  const humanSuggestion = useMemo(() => {
    const needsHuman =
      enginePersona === 'human' ||
      settings.suggestionSource === 'human' ||
      activeTab === 'analysis' ||
      activeTab === 'play';
    if (!needsHuman || isEditorMode || gameStatus.isGameOver) return null;
    if (enginePersona === 'human' && displayedActiveAnalysis.lines[0]) {
      const topH = displayedActiveAnalysis.lines[0];
      return {
        uci: topH.bestMoveUci,
        san: topH.bestMoveSan,
        source: topH.depth === 0 ? ('book' as const) : ('engine_human' as const),
        cpFromBest: 0,
        reasoning: topH.humanNote ?? 'Natural human move',
        humanScore: topH.humanLikelihood ?? 80,
      };
    }
    const validLines = activeAnalysis.fen === currentFen ? activeAnalysis.lines : [];
    return selectHumanMove({
      fen: currentFen,
      sanHistory: activeSanHistory,
      candidates: validLines,
      level: humanLevel,
      preferVariety: false,
    });
  }, [
    activeTab,
    settings.suggestionSource,
    isEditorMode,
    gameStatus.isGameOver,
    enginePersona,
    displayedActiveAnalysis.lines,
    activeAnalysis.fen,
    activeAnalysis.lines,
    currentFen,
    activeSanHistory,
    humanLevel,
  ]);

  const handlePlayHumanMove = useCallback(() => {
    if (!humanSuggestion) return;
    handlePlayUciSequence([humanSuggestion.uci]);
  }, [humanSuggestion, handlePlayUciSequence]);

  // Top Best Move summary reflecting active Stockfish Analyze Mode (zero-allocation FEN piece lookup)
  const bestMoveCard = useMemo(() => {
    if (
      isEditorMode ||
      gameStatus.isGameOver ||
      !settings.engineEnabled ||
      (puzzleSession && puzzleSession.status !== 'solved')
    )
      return null;
    if (displayedActiveAnalysis.fen !== currentFen || displayedActiveAnalysis.lines.length === 0) return null;
    const top = displayedActiveAnalysis.lines[0];
    if (!top?.bestMoveUci || !top.bestMoveSan) return null;
    return {
      uci: top.bestMoveUci,
      san: top.bestMoveSan,
      pieceType: getPieceTypeFromFen(currentFen, top.bestMoveUci.slice(0, 2)),
      color: sideToMove,
      evalLabel: formatEvalScore(top.scoreType, top.scoreWhite),
      whiteEdge: top.scoreWhite >= 0,
      depth: activeAnalysis.depth,
      isSearching: activeAnalysis.isSearching,
      styleNote: top.styleNote ?? styledAnalysisResult.topReasoning,
    };
  }, [
    isEditorMode,
    gameStatus.isGameOver,
    settings.engineEnabled,
    puzzleSession,
    displayedActiveAnalysis,
    activeAnalysis.depth,
    activeAnalysis.isSearching,
    currentFen,
    sideToMove,
    styledAnalysisResult.topReasoning,
  ]);

  const humanMoveCard = useMemo(() => {
    if (
      isEditorMode ||
      gameStatus.isGameOver ||
      (puzzleSession && puzzleSession.status !== 'solved') ||
      !humanSuggestion
    ) {
      return null;
    }
    const meta = HUMAN_LEVELS.find((l) => l.id === humanLevel) ?? HUMAN_LEVELS[1];
    return {
      ...humanSuggestion,
      pieceType: getPieceTypeFromFen(currentFen, humanSuggestion.uci.slice(0, 2)),
      color: sideToMove,
      levelLabel: meta.label,
      approxElo: meta.approxElo,
    };
  }, [isEditorMode, gameStatus.isGameOver, puzzleSession, humanSuggestion, currentFen, sideToMove, humanLevel]);

  const humanLevelMeta = useMemo(
    () => HUMAN_LEVELS.find((l) => l.id === humanLevel) ?? HUMAN_LEVELS[1],
    [humanLevel]
  );

  // Precompute visible move pills with bounded O(1) cache so live eval ticks never re-classify unchanged moves
  const visibleMovePills = useMemo(() => {
    if (moves.length === 0) return [];
    const slice = moves.slice(Math.max(0, currentPly - 6), Math.max(6, currentPly + 2));
    const hasEvals = realEvalsByPly.size > 0;
    const cache = pillClassCacheRef.current;
    return slice.map((mv) => {
      const rev = reviewReport?.reviewedMoves.find(
        (rm) => rm.ply === mv.ply && rm.fenAfter === mv.fenAfter
      );
      if (rev) return { mv, mvCls: rev.classification };

      const eb = hasEvals ? realEvalsByPly.get(mv.ply - 1) : undefined;
      const ea = hasEvals ? realEvalsByPly.get(mv.ply) : undefined;
      const canClassify =
        Boolean(eb && ea && (!eb.fen || eb.fen === mv.fenBefore) && (!ea.fen || ea.fen === mv.fenAfter));
      const cacheKey = `${mv.ply}:${mv.fenAfter}:${canClassify ? `${eb!.depth}:${ea!.depth}` : 'bk'}`;
      if (cache.has(cacheKey)) {
        return { mv, mvCls: cache.get(cacheKey) ?? null };
      }

      let mvCls: MoveClassification | null = null;
      if (canClassify && eb && ea) {
        mvCls = classifyEvaluatedMove({
          move: mv,
          plyIndex: mv.ply - 1,
          sanHistory: sanHistoryAll,
          evalBefore: { scoreType: eb.scoreType, scoreWhite: eb.scoreWhite },
          evalAfter: { scoreType: ea.scoreType, scoreWhite: ea.scoreWhite },
          bestMoveUci: eb.bestMoveUci,
          bestMoveSan: eb.bestMoveSan,
          secondBestScoreType: eb.secondBestScoreType,
          secondBestScoreWhite: eb.secondBestScoreWhite,
          pvSan: eb.pvSan,
          searchDepth: Math.min(eb.depth, ea.depth),
        }).classification;
      } else {
        const bk = isMoveInBookOnly(sanHistoryAll, mv.ply - 1, mv.fenAfter);
        if (bk.isBook) mvCls = 'book';
      }

      if (cache.size >= 240) {
        const oldest = cache.keys().next().value;
        if (oldest) cache.delete(oldest);
      }
      cache.set(cacheKey, mvCls);
      return { mv, mvCls };
    });
  }, [moves, currentPly, sanHistoryAll, reviewReport, realEvalsByPly]);

  const handleChessBoardMove = useCallback(
    (from: string, to: string, promotion?: PieceType) => {
      if (previewState) {
        setPreviewState(null);
        return false;
      }
      if (
        settings.gameMode === 'play_bot' &&
        !isEditorMode &&
        !puzzleSession &&
        sideToMove !== (settings.playerColor === 'white' ? 'w' : 'b')
      ) {
        if (settings.soundEnabled) playChessSound('illegal');
        return false;
      }
      return handleMove(from, to, promotion);
    },
    [
      previewState,
      settings.gameMode,
      settings.playerColor,
      settings.soundEnabled,
      isEditorMode,
      puzzleSession,
      sideToMove,
      handleMove,
    ]
  );

  const handlePreviewCandidate = useCallback(
    (fenAfter: string, uciSequence: string[], label: string) => {
      setPreviewState({ fen: fenAfter, uciSequence, label });
    },
    []
  );

  const handleClearPreview = useCallback(() => setPreviewState(null), []);
  const handleOpenToolsTab = useCallback(() => setActiveTab('tools'), []);
  const handleClearPendingCoachQuestion = useCallback(() => setPendingCoachQuestion(null), []);
  const handleChangeHumanLevel = useCallback(
    (lvl: HumanLevelId) => updateSettings({ humanLevel: lvl }),
    [updateSettings]
  );
  const handleToggleHumanBot = useCallback(
    (enabled: boolean) => updateSettings({ humanBotEnabled: enabled }),
    [updateSettings]
  );

  const lastStableEvalRef = useRef<{ scoreType: 'cp' | 'mate'; scoreWhite: number }>({
    scoreType: 'cp',
    scoreWhite: 20,
  });

  const evalBarState = useMemo(() => {
    if (gameStatus.label.startsWith('Checkmate')) {
      const mate = {
        scoreType: 'mate' as const,
        scoreWhite: sideToMove === 'w' ? -1 : 1,
      };
      lastStableEvalRef.current = mate;
      return mate;
    }
    if (gameStatus.isGameOver) {
      const draw = { scoreType: 'cp' as const, scoreWhite: 0 };
      lastStableEvalRef.current = draw;
      return draw;
    }
    // Keep previous real eval smoothly during brief move transitions instead of snapping to 0.00!
    if (activeAnalysis.fen === currentFen && activeAnalysis.lines[0]) {
      const top = activeAnalysis.lines[0];
      const next = { scoreType: top.scoreType, scoreWhite: top.scoreWhite };
      lastStableEvalRef.current = next;
      return next;
    }
    return lastStableEvalRef.current;
  }, [activeAnalysis.fen, activeAnalysis.lines, currentFen, gameStatus.isGameOver, gameStatus.label, sideToMove]);

  const topColor: PieceColor = settings.orientation === 'white' ? 'b' : 'w';
  const bottomColor: PieceColor = settings.orientation === 'white' ? 'w' : 'b';

  const activeBotMeta = useMemo(
    () => getBotStyleMeta(settings.botStyle),
    [settings.botStyle]
  );
  const botStyleLabel = activeBotMeta.label;

  const renderPlayerStrip = (color: PieceColor) => {
    const isWhite = color === 'w';
    const captured = isWhite ? material.capturedByWhite : material.capturedByBlack;
    const adv = isWhite ? material.whiteAdvantage : -material.whiteAdvantage;
    const isTurn = !isEditorMode && sideToMove === color && !gameStatus.isGameOver;
    const isBot = settings.gameMode === 'play_bot' && color !== (settings.playerColor === 'white' ? 'w' : 'b');

    return (
      <div
        className={`flex items-center justify-between gap-2 px-3 py-2 rounded-xl border transition-all duration-200 min-h-[40px] my-1 ${
          isTurn
            ? 'bg-[#1E1B15] border-[#D4A84F]/60 shadow-[0_0_18px_rgba(212,168,79,0.13)]'
            : 'bg-[#161411]/85 border-white/8'
        }`}
      >
        <div className="flex items-center gap-2.5 min-w-0">
          {isBot ? (
            <span className="w-6 h-6 rounded-lg bg-gradient-to-br from-[#2C261B] to-[#1A1610] border border-[#D4A84F]/45 flex items-center justify-center shrink-0 text-[#D4A84F]">
              {humanBotEnabled ? (
                <User className="w-3.5 h-3.5" />
              ) : (
                <BotStyleIcon iconKey={activeBotMeta.iconKey} className="w-3.5 h-3.5" />
              )}
            </span>
          ) : (
            <span
              className={`w-5 h-5 rounded-md border shrink-0 shadow-sm ${
                isWhite ? 'bg-gradient-to-b from-[#FAF5E9] to-[#E2D9C4] border-[#3A2E21]' : 'bg-gradient-to-b from-[#2A2520] to-[#191612] border-[#6E6454]'
              }`}
              aria-hidden="true"
            />
          )}
          <span className="text-xs font-semibold text-[#F4EFE6] truncate tracking-tight">
            {isBot
              ? humanBotEnabled
                ? `Human · ${HUMAN_LEVELS.find((l) => l.id === humanLevel)?.label ?? 'Club'} (${HUMAN_LEVELS.find((l) => l.id === humanLevel)?.approxElo ?? 1600})`
                : `${botStyleLabel} · ${settings.botElo} Elo`
              : settings.gameMode === 'play_bot'
                ? `You · ${isWhite ? 'White' : 'Black'}`
                : isWhite
                  ? 'White'
                  : 'Black'}
          </span>
          {isBot && !humanBotEnabled && (
            <span className="hidden sm:inline text-[11px] text-[#9E9689] truncate">
              {activeBotMeta.styleTag}
            </span>
          )}
          {isTurn && (
            <span className="text-[11px] font-semibold text-[#D4A84F] whitespace-nowrap shrink-0">
              {isBot && isBotThinking ? 'Thinking…' : 'To Move'}
            </span>
          )}
        </div>

        <div className="flex items-center gap-2 overflow-hidden shrink-0">
          {captured.length > 0 && (
            <div className="flex items-center -space-x-1">
              {captured.map((p, idx) => (
                <div key={`${color}-cap-${idx}`} className="w-4 h-4">
                  <ChessPiece type={p} color={isWhite ? 'b' : 'w'} className="w-4 h-4" />
                </div>
              ))}
            </div>
          )}
          {adv > 0 && (
            <span className="font-mono-tabular text-[11px] font-bold text-[#F2C94C]">
              +{adv}
            </span>
          )}
          {settings.timeControl !== 'untimed' && !isEditorMode && !puzzleSession && (
            <ChessClock
              remainingMs={isWhite ? clockState.whiteMs : clockState.blackMs}
              active={clockState.running && clockState.activeColor === color && !gameStatus.isGameOver}
              flagged={clockState.flaggedColor === color}
              sideLabel={isWhite ? 'White' : 'Black'}
            />
          )}
        </div>
      </div>
    );
  };

  const isEmeraldTheme = settings.boardTheme === 'emerald_marble';
  const isClassicGreenTheme = settings.boardTheme === 'classic_green';

  const liveCoachRemark = useMemo(() => {
    if (puzzleSession) {
      if (puzzleSession.status === 'solved') return `Solved! ${puzzleSession.puzzle.title}`;
      if (puzzleSession.status === 'wrong') return 'Not the best move — try again or tap Hint.';
      return `Puzzle (${puzzleSession.puzzle.rating} Elo): Find the winning move!`;
    }
    if (gameStatus.isGameOver) return gameStatus.label;
    if (botLastReasoning && settings.gameMode === 'play_bot') return botLastReasoning;
    if (moves.length === 0) {
      return enginePersona === 'human'
        ? `Human Engine (${humanLevelMeta.label} ~${humanLevelMeta.approxElo}) & Opening Book ready.`
        : `Stockfish (${activeEngineStyleMeta.label}) & Opening Book ready.`;
    }
    if (currentOpening) return `${currentOpening.eco} ${currentOpening.name}`;
    if (enginePersona === 'human' && displayedActiveAnalysis.lines[0]) {
      const hLine = displayedActiveAnalysis.lines[0];
      return `Human Engine (${humanLevelMeta.label}): ${hLine.bestMoveSan}${
        hLine.humanLikelihood ? ` (${hLine.humanLikelihood}%)` : ''
      }${hLine.humanNote ? ` · ${hLine.humanNote}` : ''}`;
    }
    if (bestMoveCard) {
      if (engineStyle !== 'universal') {
        return `${activeEngineStyleMeta.label} Stockfish: ${bestMoveCard.san} (${bestMoveCard.evalLabel})${
          bestMoveCard.styleNote ? ` · ${bestMoveCard.styleNote}` : ''
        }`;
      }
      return `Best move is ${bestMoveCard.san} (${bestMoveCard.evalLabel}) at depth ${bestMoveCard.depth}.`;
    }
    return gameStatus.label;
  }, [
    puzzleSession,
    gameStatus,
    botLastReasoning,
    settings.gameMode,
    moves.length,
    currentOpening,
    enginePersona,
    engineStyle,
    activeEngineStyleMeta.label,
    humanLevelMeta,
    displayedActiveAnalysis.lines,
    bestMoveCard,
  ]);

  const evalMoveDots = useMemo(() => {
    if (!reviewReport?.reviewedMoves?.length) return undefined;
    const map: Record<number, { color: string; label: string }> = {};
    for (const m of reviewReport.reviewedMoves) {
      if (['brilliant', 'great', 'mistake', 'blunder', 'missed_win'].includes(m.classification)) {
        const meta = CLASSIFICATION_META[m.classification];
        map[m.ply] = { color: meta.color, label: `${m.san} (${meta.label})` };
      }
    }
    return map;
  }, [reviewReport]);

  const activeNavGroup: 'play' | 'puzzles' | 'analysis' | 'openings' | 'library' | 'profile' =
    activeTab === 'play'
      ? 'play'
      : activeTab === 'puzzles'
        ? 'puzzles'
        : activeTab === 'openings'
          ? 'openings'
          : activeTab === 'library'
            ? 'library'
            : activeTab === 'profile' || activeTab === 'tools'
              ? 'profile'
              : 'analysis';

  const handleSelectNav = useCallback(
    (navId: 'play' | 'puzzles' | 'analysis' | 'openings' | 'library' | 'profile') => {
      if (navId === 'play') {
        updateSettings({ gameMode: 'play_bot' });
        setActiveTab('play');
      } else if (navId === 'profile') {
        setActiveTab('profile');
      } else {
        setActiveTab(navId);
      }
      if (sidebarCollapsed) setSidebarCollapsed(false);
    },
    [updateSettings, sidebarCollapsed]
  );

  const handleDragOverPgn = useCallback((e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    if (!isDraggingPgn) setIsDraggingPgn(true);
  }, [isDraggingPgn]);

  const handleDropPgn = useCallback(
    (e: React.DragEvent<HTMLDivElement>) => {
      e.preventDefault();
      setIsDraggingPgn(false);
      const file = e.dataTransfer.files?.[0];
      if (file) {
        file.text().then((text) => {
          if (text.trim()) {
            const res = handleImportPgn(text);
            if (res.ok) setActiveTab('analysis');
          }
        });
        return;
      }
      const droppedText = e.dataTransfer.getData('text/plain');
      if (droppedText.trim()) {
        const res = handleImportPgn(droppedText);
        if (res.ok) setActiveTab('analysis');
      }
    },
    [handleImportPgn]
  );

  return (
    <div
      data-anim-quality={perfBudget.animationQuality}
      data-reduced-effects={String(perfBudget.reduceEffects)}
      data-page-hidden={String(!isPageVisible)}
      onDragOver={handleDragOverPgn}
      onDragLeave={(e) => {
        if (e.currentTarget === e.target) setIsDraggingPgn(false);
      }}
      onDrop={handleDropPgn}
      className={`min-h-screen text-[#F2EDE4] flex flex-col transition-colors duration-300 relative ${
        isClassicGreenTheme
          ? 'classic-charcoal-atmosphere'
          : isEmeraldTheme
            ? 'emerald-atmosphere'
            : 'studio-walnut-atmosphere'
      }`}
    >
      {isDraggingPgn && (
        <div className="fixed inset-0 z-50 bg-black/75 border-2 border-dashed border-[#D4A84F] flex items-center justify-center pointer-events-none">
          <div className="px-6 py-4 rounded-2xl bg-[#1A1814] border border-[#D4A84F]/60 text-center">
            <div className="font-display text-lg font-bold text-[#F2C94C]">Drop PGN to Import</div>
            <p className="text-xs text-[#B8AFA0] mt-1">Loads moves straight onto the Crown &amp; Oak board.</p>
          </div>
        </div>
      )}
      {/* Strict 3-Zone Top Navigation Bar */}
      <header
        className={`sticky top-0 z-30 border-b transition-colors duration-300 ${
          isClassicGreenTheme
            ? 'border-white/10 bg-[#23211E]/95'
            : isEmeraldTheme
              ? 'border-[#86B896]/15 bg-[#0D1E15]/95'
              : 'border-white/10 bg-[#171512]/95'
        }`}
      >
        <div className="max-w-[1440px] mx-auto px-4 sm:px-6 h-14 flex items-center justify-between gap-4">
          <a
            href="#top"
            onClick={(e) => {
              e.preventDefault();
              setActiveTab('analysis');
            }}
            className="font-display text-lg font-bold tracking-tight text-[#F5F0E6] whitespace-nowrap shrink-0 flex items-center gap-2.5"
          >
            <span className="w-7 h-7 rounded-lg bg-gradient-to-br from-[#342B1B] to-[#1A1610] border border-[#D4A84F]/45 flex items-center justify-center shadow-sm">
              <Crown className="w-4 h-4 text-[#E6BC64]" />
            </span>
            <span>Crown &amp; Oak</span>
          </a>

          <nav className="hidden lg:flex items-center gap-5 text-[13px] font-medium text-[#B8AFA0]">
            {(
              [
                ['play', 'Play'],
                ['puzzles', 'Puzzles'],
                ['analysis', 'Analysis'],
                ['openings', 'Openings'],
                ['library', 'Library'],
                ['profile', 'Profile'],
              ] as const
            ).map(([navId, label]) => (
              <button
                key={navId}
                type="button"
                onClick={() => handleSelectNav(navId)}
                className={`py-1.5 border-b-2 transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                  activeNavGroup === navId
                    ? 'border-[#D4A84F] text-[#F7F2E9] font-semibold'
                    : 'border-transparent hover:text-[#F2EDE4] hover:border-white/25'
                }`}
              >
                {label}
              </button>
            ))}
          </nav>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setSidebarCollapsed((v) => !v)}
              className="hidden lg:inline-flex items-center justify-center p-2 rounded-lg bg-[#24211C] hover:bg-[#312D26] border border-white/10 text-[#D6CEC0] cursor-pointer"
              title={sidebarCollapsed ? 'Expand side panel' : 'Collapse side panel'}
              aria-label={sidebarCollapsed ? 'Expand side panel' : 'Collapse side panel'}
            >
              {sidebarCollapsed ? <PanelRightOpen className="w-4 h-4" /> : <PanelRightClose className="w-4 h-4" />}
            </button>
            <button
              type="button"
              onClick={() => setNewGameModalOpen(true)}
              className="px-4 py-2 rounded-lg bg-gradient-to-b from-[#E1B862] to-[#C8993E] hover:from-[#EAC473] hover:to-[#D4A84F] text-[#15130E] text-xs font-bold tracking-wide cursor-pointer whitespace-nowrap shrink-0 shadow-[0_2px_12px_rgba(212,168,79,0.28)]"
            >
              New Game
            </button>
          </div>
        </div>
      </header>

      {/* Main Responsive Workspace — Full-width Dashboard 2.0 on Profile, Adaptive Workstation otherwise */}
      <main className="flex-1 max-w-[1440px] w-full mx-auto px-3 sm:px-6 py-4 lg:py-5 pb-24 lg:pb-5">
        {activeTab === 'profile' ? (
          <PerformanceDashboard
            profile={playerProfile}
            savedGames={savedGames}
            puzzleProgress={puzzleProgress}
            onUpdateUsername={(username) =>
              setPlayerProfile((prev) => ({ ...prev, username }))
            }
            onReplayGame={(g) => {
              handleImportPgn(g.pgn);
              setActiveTab('moves');
            }}
            onReviewGame={(g) => {
              const res = handleImportPgn(g.pgn);
              if (res.ok) {
                setActiveTab('review');
                window.setTimeout(() => void handleRunGameReview(), 120);
              }
            }}
            onToggleFavoriteGame={handleToggleFavoriteGame}
            onDeleteSavedGame={(id) =>
              setSavedGames((prev) => prev.filter((g) => g.id !== id))
            }
            onOpenSettings={() => setActiveTab('tools')}
            onOpenLibrary={() => setActiveTab('library')}
            onTrainPuzzles={() => setActiveTab('puzzles')}
            onPlayGame={() => handleSelectNav('play')}
          />
        ) : (
        <div
          className={`grid grid-cols-1 gap-5 items-start ${
            sidebarCollapsed
              ? 'lg:grid-cols-1'
              : 'lg:grid-cols-[minmax(0,1fr)_435px] xl:grid-cols-[minmax(0,1fr)_475px]'
          }`}
        >
          {/* Left / Center: Board Stage */}
          <section className="flex flex-col items-center w-full">
            <div
              className="flex flex-col"
              style={{
                width: `${computedBoardSizePx + evalBarOffsetPx}px`,
              }}
            >
              {/* Workspace Mode Switch + Quick Review + Board Controls */}
              <div className="mb-2 space-y-2" style={{ paddingLeft: `${evalBarOffsetPx}px` }}>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="inline-flex items-center p-0.5 rounded-lg bg-[#171511] border border-white/10">
                    <button
                      type="button"
                      onClick={() => updateSettings({ gameMode: 'analysis' })}
                      className={`px-2.5 sm:px-3 py-1.5 rounded-md text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                        settings.gameMode === 'analysis'
                          ? 'bg-[#2C271E] text-[#E6BC64] shadow-sm'
                          : 'text-[#9E9689] hover:text-[#F2EDE4]'
                      }`}
                    >
                      Analyze
                    </button>
                    <button
                      type="button"
                      onClick={() => updateSettings({ gameMode: 'play_bot', humanBotEnabled: false })}
                      className={`flex items-center gap-1 px-2.5 sm:px-3 py-1.5 rounded-md text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                        settings.gameMode === 'play_bot' && !humanBotEnabled
                          ? 'bg-[#D4A84F] text-[#15130E] shadow-sm'
                          : 'text-[#9E9689] hover:text-[#F2EDE4]'
                      }`}
                    >
                      <Bot className="w-3.5 h-3.5" />
                      <span>Play Bot</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => updateSettings({ gameMode: 'play_bot', humanBotEnabled: true })}
                      className={`flex items-center gap-1 px-2.5 sm:px-3 py-1.5 rounded-md text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                        settings.gameMode === 'play_bot' && humanBotEnabled
                          ? 'bg-[#D4A84F] text-[#15130E] shadow-sm'
                          : 'text-[#9E9689] hover:text-[#F2EDE4]'
                      }`}
                      title="Play against a realistic human-calibrated opponent"
                    >
                      <User className="w-3.5 h-3.5" />
                      <span>Play Human</span>
                    </button>
                  </div>

                  <button
                    type="button"
                    onClick={handleRunGameReview}
                    className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#231F18] hover:bg-[#2F2A20] border border-[#D4A84F]/35 text-xs font-semibold text-[#E6BC64] transition-colors cursor-pointer whitespace-nowrap shrink-0"
                  >
                    <Award className="w-3.5 h-3.5" />
                    <span>Review</span>
                  </button>
                </div>

                {/* Active Bot Personality Strip (1-click Personality & Elo switcher before or during Bot match) */}
                {settings.gameMode === 'play_bot' && !humanBotEnabled && (
                  <button
                    type="button"
                    onClick={() => setNewGameModalOpen(true)}
                    className="w-full flex items-center justify-between gap-2.5 px-3 py-2 rounded-lg bg-[#191713] hover:bg-[#211E18] border border-[#D4A84F]/30 text-left transition-colors cursor-pointer"
                    title="Change AI Personality, Elo, color, or start a fresh match"
                  >
                    <span className="flex items-center gap-2 min-w-0">
                      <span className="text-[#D4A84F] shrink-0">
                        <BotStyleIcon iconKey={activeBotMeta.iconKey} className="w-4 h-4" />
                      </span>
                      <span className="text-xs font-semibold text-[#F4EFE6] truncate">
                        {activeBotMeta.label}
                      </span>
                      <span className="hidden sm:inline text-[11px] text-[#9E9689] truncate">
                        · {activeBotMeta.styleTag}
                      </span>
                    </span>
                    <span className="flex items-center gap-2 shrink-0">
                      <span className="font-mono-tabular text-[11px] font-semibold text-[#E6BC64]">
                        {settings.botElo} Elo
                      </span>
                      <span className="text-[11px] font-medium text-[#D4A84F]">Change</span>
                    </span>
                  </button>
                )}

                {/* Inline Human Strength & Color Selector when Play Human is active */}
                {settings.gameMode === 'play_bot' && humanBotEnabled && (
                  <div className="flex flex-wrap items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg bg-[#191713] border border-[#D4A84F]/30">
                    <div className="flex items-center gap-1">
                      {HUMAN_LEVELS.map((lvl) => (
                        <button
                          key={lvl.id}
                          type="button"
                          onClick={() => updateSettings({ humanLevel: lvl.id })}
                          title={`${lvl.label} (~${lvl.approxElo}): ${lvl.description}`}
                          className={`px-2 py-1 rounded text-[11px] font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                            humanLevel === lvl.id
                              ? 'bg-[#D4A84F] text-[#15130E]'
                              : 'text-[#A89F91] hover:text-[#F2EDE4] hover:bg-white/[0.05]'
                          }`}
                        >
                          {lvl.id === 'gm' ? 'GM' : lvl.label}
                        </button>
                      ))}
                    </div>
                    <div className="flex items-center gap-1 p-0.5 rounded bg-[#12110E] border border-white/8">
                      <button
                        type="button"
                        onClick={() => updateSettings({ playerColor: 'white', orientation: 'white' })}
                        className={`px-2 py-0.5 rounded text-[10px] font-semibold cursor-pointer ${
                          settings.playerColor === 'white'
                            ? 'bg-[#EFE7D6] text-[#15130E]'
                            : 'text-[#9E9689] hover:text-[#F2EDE4]'
                        }`}
                      >
                        Play White
                      </button>
                      <button
                        type="button"
                        onClick={() => updateSettings({ playerColor: 'black', orientation: 'black' })}
                        className={`px-2 py-0.5 rounded text-[10px] font-semibold cursor-pointer ${
                          settings.playerColor === 'black'
                            ? 'bg-[#363128] text-[#F2EDE4]'
                            : 'text-[#9E9689] hover:text-[#F2EDE4]'
                        }`}
                      >
                        Play Black
                      </button>
                    </div>
                  </div>
                )}

                {/* UPPER Navigation Controls Bar — Pinned above board with zero layout shift */}
                <div className="grid grid-cols-8 gap-1 rounded-xl bg-[#191713]/95 border border-white/10 p-1 shadow-[0_6px_18px_rgba(0,0,0,0.28)]">
                  <button
                    type="button"
                    onClick={() => handleGoToPly(0)}
                    disabled={currentPly === 0 || isEditorMode}
                    className="h-9 rounded-lg flex items-center justify-center hover:bg-white/8 disabled:opacity-30 disabled:pointer-events-none text-[#E6DFD3] cursor-pointer"
                    title="First move (Home)"
                    aria-label="First move"
                  >
                    <ChevronFirst className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => handleGoToPly(currentPly - 1)}
                    disabled={currentPly === 0 || isEditorMode}
                    className="h-9 rounded-lg flex items-center justify-center hover:bg-white/8 disabled:opacity-30 disabled:pointer-events-none text-[#E6DFD3] cursor-pointer"
                    title="Previous move (Left Arrow)"
                    aria-label="Previous move"
                  >
                    <ChevronLeft className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => handleGoToPly(currentPly + 1)}
                    disabled={currentPly >= moves.length || isEditorMode}
                    className="h-9 rounded-lg flex items-center justify-center hover:bg-white/8 disabled:opacity-30 disabled:pointer-events-none text-[#E6DFD3] cursor-pointer"
                    title="Next move (Right Arrow)"
                    aria-label="Next move"
                  >
                    <ChevronRight className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => handleGoToPly(moves.length)}
                    disabled={currentPly >= moves.length || isEditorMode}
                    className="h-9 rounded-lg flex items-center justify-center hover:bg-white/8 disabled:opacity-30 disabled:pointer-events-none text-[#E6DFD3] cursor-pointer"
                    title="Latest move (End)"
                    aria-label="Latest move"
                  >
                    <ChevronLast className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={handleUndo}
                    disabled={undoStack.length === 0 && currentPly === 0}
                    className="h-9 rounded-lg flex items-center justify-center hover:bg-white/8 disabled:opacity-30 disabled:pointer-events-none text-[#E6DFD3] cursor-pointer"
                    title="Undo / Takeback"
                    aria-label="Undo move"
                  >
                    <Undo2 className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={handleRedo}
                    disabled={redoStack.length === 0 && currentPly >= moves.length}
                    className="h-9 rounded-lg flex items-center justify-center hover:bg-white/8 disabled:opacity-30 disabled:pointer-events-none text-[#E6DFD3] cursor-pointer"
                    title="Redo"
                    aria-label="Redo move"
                  >
                    <Redo2 className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={handleFlipBoard}
                    className="h-9 rounded-lg flex items-center justify-center hover:bg-white/8 text-[#E6DFD3] cursor-pointer"
                    title="Flip board (F)"
                    aria-label="Flip board"
                  >
                    <FlipVertical2 className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={handleRestart}
                    className="h-9 rounded-lg flex items-center justify-center hover:bg-[#D4A84F]/12 text-[#D4A84F] cursor-pointer"
                    title="Restart position"
                    aria-label="Restart position"
                  >
                    <RotateCcw className="w-4 h-4" />
                  </button>
                </div>
              </div>

              {/* Move Advisor & Quick Stockfish Analysis Mode Strip */}
              {!isEditorMode && (settings.engineEnabled || suggestionSource === 'human') && (
                <div className="mb-1.5 space-y-1.5" style={{ paddingLeft: `${evalBarOffsetPx}px` }}>
                  {gameStatus.isGameOver ? (
                    <div className="w-full h-11 px-3 rounded-xl bg-gradient-to-r from-[#241E14] to-[#181511] border border-[#D4A84F]/55 flex items-center justify-between gap-2 shadow-[0_6px_18px_rgba(0,0,0,0.38)]">
                      <div className="flex items-center gap-2 min-w-0">
                        <Trophy className="w-4 h-4 text-[#F2C94C] shrink-0" />
                        <span className="text-xs font-bold text-[#F7F3EB] truncate">
                          {gameStatus.label}
                        </span>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={handleRunGameReview}
                          className="px-2.5 py-1 rounded-md bg-[#2A251D] hover:bg-[#363026] border border-[#D4A84F]/35 text-[11px] font-semibold text-[#F2C94C] cursor-pointer"
                        >
                          Review
                        </button>
                        <button
                          type="button"
                          onClick={handleRestart}
                          className="px-2.5 py-1 rounded-md bg-[#D4A84F] hover:bg-[#E0B760] text-[#161512] text-[11px] font-bold cursor-pointer"
                        >
                          Rematch
                        </button>
                      </div>
                    </div>
                  ) : !previewState && (suggestionSource === 'human' ? Boolean(humanMoveCard || displayedActiveAnalysis.lines[0]) : Boolean(bestMoveCard)) ? (
                    <div className="w-full h-11 px-2.5 rounded-xl bg-gradient-to-r from-[#1D1A14] to-[#161411] border border-[#D4A84F]/45 flex items-center justify-between gap-2 shadow-[0_6px_18px_rgba(0,0,0,0.32)]">
                      <div className="inline-flex items-center p-0.5 rounded-md bg-[#12110E] border border-white/10 shrink-0">
                        <button
                          type="button"
                          onClick={() => updateSettings({ enginePersona: 'stockfish', suggestionSource: 'engine' })}
                          className={`px-2 py-1 rounded text-[10px] font-bold uppercase tracking-wider cursor-pointer ${
                            suggestionSource === 'engine'
                              ? 'bg-[#D4A84F] text-[#15130E]'
                              : 'text-[#8E8577] hover:text-[#F2EDE4]'
                          }`}
                          title="Use Stockfish Engine"
                        >
                          SF
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setEngineModeDrawerOpen(false);
                            updateSettings({ enginePersona: 'human', suggestionSource: 'human' });
                          }}
                          className={`px-2 py-1 rounded text-[10px] font-bold uppercase tracking-wider cursor-pointer ${
                            suggestionSource === 'human'
                              ? 'bg-[#D4A84F] text-[#15130E]'
                              : 'text-[#8E8577] hover:text-[#F2EDE4]'
                          }`}
                          title="Switch to Human Engine (arrows & lines become human)"
                        >
                          Human
                        </button>
                      </div>

                      {suggestionSource === 'engine' && (
                        <button
                          type="button"
                          onClick={() => setEngineModeDrawerOpen((v) => !v)}
                          className={`inline-flex items-center gap-1 px-2 py-1 rounded-md border text-[11px] font-semibold transition-colors cursor-pointer shrink-0 ${
                            engineModeDrawerOpen || engineStyle !== 'universal'
                              ? 'bg-[#2C2518] border-[#D4A84F]/60 text-[#F2C94C]'
                              : 'bg-[#12110E] border-white/10 text-[#C8BFAF] hover:text-[#F2EDE4] hover:border-white/25'
                          }`}
                          title={`Stockfish Mode: ${activeEngineStyleMeta.label} (${activeEngineStyleMeta.styleTag}). Tap to switch modes.`}
                        >
                          <BotStyleIcon iconKey={activeEngineStyleMeta.iconKey} className="w-3 h-3 shrink-0" />
                          <span className="max-w-[78px] sm:max-w-none truncate">{activeEngineStyleMeta.label}</span>
                        </button>
                      )}

                      {suggestionSource === 'human' && (humanMoveCard || displayedActiveAnalysis.lines[0]) ? (
                        <button
                          type="button"
                          onClick={() => {
                            const uci = displayedActiveAnalysis.lines[0]?.bestMoveUci ?? humanMoveCard?.uci;
                            if (uci) handlePlayUciSequence([uci]);
                          }}
                          className="flex-1 h-9 px-2 rounded-lg hover:bg-white/[0.05] transition-colors flex items-center justify-between gap-2 cursor-pointer min-w-0"
                          title={`Play human engine move ${
                            displayedActiveAnalysis.lines[0]?.bestMoveSan ?? humanMoveCard?.san
                          }`}
                        >
                          <div className="flex items-center gap-2 min-w-0">
                            <div className="w-6 h-6 shrink-0">
                              <ChessPiece
                                type={humanMoveCard?.pieceType ?? 'p'}
                                color={sideToMove}
                                className="w-6 h-6"
                              />
                            </div>
                            <span className="font-display text-lg font-bold text-[#F7F3EB] tracking-tight leading-none">
                              {displayedActiveAnalysis.lines[0]?.bestMoveSan ?? humanMoveCard?.san}
                            </span>
                            <span className="text-[11px] text-[#A89F91] truncate hidden sm:inline">
                              · {displayedActiveAnalysis.lines[0]?.humanNote ?? humanMoveCard?.reasoning}
                            </span>
                          </div>
                          <span className="font-mono-tabular text-[11px] font-bold px-2 py-1 rounded-md bg-[#2A251D] text-[#E6BC64] border border-[#D4A84F]/35 shrink-0">
                            {humanLevelMeta.label} {humanLevelMeta.approxElo}
                          </span>
                        </button>
                      ) : bestMoveCard ? (
                        <button
                          type="button"
                          onClick={() => handlePlayUciSequence([bestMoveCard.uci])}
                          className="flex-1 h-9 px-1.5 rounded-lg hover:bg-white/[0.05] transition-colors flex items-center justify-between gap-2 cursor-pointer min-w-0"
                          title={`Play ${activeEngineStyleMeta.label} move ${bestMoveCard.san} (depth ${bestMoveCard.depth})`}
                        >
                          <div className="flex items-center gap-1.5 min-w-0">
                            <div className="w-6 h-6 shrink-0">
                              <ChessPiece type={bestMoveCard.pieceType} color={bestMoveCard.color} className="w-6 h-6" />
                            </div>
                            <span className="font-display text-lg font-bold text-[#F7F3EB] tracking-tight leading-none shrink-0">
                              {bestMoveCard.san}
                            </span>
                            <span className="text-[11px] text-[#A89F91] truncate hidden sm:inline">
                              {engineStyle !== 'universal' && bestMoveCard.styleNote
                                ? `· ${bestMoveCard.styleNote}`
                                : `· d${bestMoveCard.depth}`}
                            </span>
                          </div>
                          <span
                            className={`font-mono-tabular text-xs font-extrabold px-2 py-1 rounded-md leading-none shrink-0 ${
                              bestMoveCard.whiteEdge
                                ? 'bg-[#F2EDE4] text-[#141310]'
                                : 'bg-[#29251F] text-[#F2EDE4] border border-white/15'
                            }`}
                          >
                            {bestMoveCard.evalLabel}
                          </span>
                        </button>
                      ) : null}
                    </div>
                  ) : (
                    <div className="w-full h-11 px-2.5 rounded-xl bg-[#171511]/85 border border-white/10 flex items-center justify-between gap-2">
                      <div className="inline-flex items-center p-0.5 rounded-md bg-[#12110E] border border-white/10 shrink-0">
                        <button
                          type="button"
                          onClick={() => updateSettings({ enginePersona: 'stockfish', suggestionSource: 'engine' })}
                          className={`px-2 py-1 rounded text-[10px] font-bold uppercase tracking-wider cursor-pointer ${
                            suggestionSource === 'engine'
                              ? 'bg-[#2C271E] text-[#E6BC64]'
                              : 'text-[#8E8577] hover:text-[#F2EDE4]'
                          }`}
                        >
                          SF
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setEngineModeDrawerOpen(false);
                            updateSettings({ enginePersona: 'human', suggestionSource: 'human' });
                          }}
                          className={`px-2 py-1 rounded text-[10px] font-bold uppercase tracking-wider cursor-pointer ${
                            suggestionSource === 'human'
                              ? 'bg-[#2C271E] text-[#E6BC64]'
                              : 'text-[#8E8577] hover:text-[#F2EDE4]'
                          }`}
                        >
                          Human
                        </button>
                      </div>
                      {suggestionSource === 'engine' && (
                        <button
                          type="button"
                          onClick={() => setEngineModeDrawerOpen((v) => !v)}
                          className="inline-flex items-center gap-1 px-2 py-1 rounded-md bg-[#12110E] border border-white/10 text-[11px] font-semibold text-[#C8BFAF] hover:text-[#F2EDE4] cursor-pointer shrink-0"
                        >
                          <BotStyleIcon iconKey={activeEngineStyleMeta.iconKey} className="w-3 h-3 text-[#D4A84F]" />
                          <span>{activeEngineStyleMeta.label}</span>
                        </button>
                      )}
                      <span className="text-xs font-medium text-[#A89F91] truncate flex-1">
                        {previewState
                          ? `Previewing ${previewState.label}`
                          : enginePersona === 'human'
                            ? 'Evaluating human candidates…'
                            : 'Analyzing position…'}
                      </span>
                      <span className="font-mono-tabular text-[11px] font-semibold text-[#8E8577]">
                        {`d${activeAnalysis.depth}`}
                      </span>
                    </div>
                  )}

                  {/* Quick 10-Mode Stockfish Analysis Selector Drawer above Board */}
                  {engineModeDrawerOpen && suggestionSource === 'engine' && !gameStatus.isGameOver && (
                    <div className="rounded-xl bg-[#161410] border border-[#D4A84F]/40 p-2.5 space-y-2 shadow-[0_12px_32px_rgba(0,0,0,0.55)]">
                      <div className="flex items-center justify-between gap-2 text-[11px]">
                        <span className="font-semibold text-[#F4EFE6]">
                          Stockfish Mode · <span className="text-[#E6BC64]">{activeEngineStyleMeta.label}</span>
                        </span>
                        <span className="font-mono-tabular text-[#9E9689]">
                          {engineEloLimit > 0 && engineEloLimit < 3200 ? `${engineEloLimit} Elo` : 'Full 3200'}
                        </span>
                      </div>
                      <div className="grid grid-cols-2 sm:grid-cols-5 gap-1">
                        {BOT_STYLES.map((st) => {
                          const active = engineStyle === st.id;
                          return (
                            <button
                              key={st.id}
                              type="button"
                              onClick={() => {
                                updateSettings({
                                  enginePersona: 'stockfish',
                                  suggestionSource: 'engine',
                                  engineStyle: st.id as BotPlayingStyle,
                                });
                                setEngineModeDrawerOpen(false);
                              }}
                              title={`${st.label}: ${st.description}`}
                              className={`px-2 py-1.5 rounded-lg flex items-center gap-1.5 text-left transition-colors cursor-pointer ${
                                active
                                  ? 'bg-[#D4A84F] text-[#15120D] font-semibold'
                                  : 'bg-[#1D1B16] text-[#B8AFA0] hover:text-[#F2EDE4] border border-white/6'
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
                    </div>
                  )}
                </div>
              )}

              <div style={{ paddingLeft: `${evalBarOffsetPx}px` }}>
                {renderPlayerStrip(topColor)}
              </div>

              {previewState && (
                <div
                  className="mb-2"
                  style={{ paddingLeft: `${evalBarOffsetPx}px` }}
                >
                  <div className="px-3 py-1.5 rounded-lg bg-[#D4A84F]/15 border border-[#D4A84F]/40 flex items-center justify-between gap-2 text-xs">
                    <span className="text-[#F2EDE4] truncate">
                      Previewing <strong className="text-[#D4A84F] font-mono-tabular">{previewState.label}</strong>
                    </span>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => {
                          const seq = previewState.uciSequence;
                          setPreviewState(null);
                          handlePlayUciSequence(seq);
                        }}
                        className="px-2 py-0.5 rounded bg-[#D4A84F] text-[#161512] font-semibold cursor-pointer"
                      >
                        Play
                      </button>
                      <button
                        type="button"
                        onClick={() => setPreviewState(null)}
                        className="px-2 py-0.5 rounded bg-black/30 border border-white/15 text-[#F2EDE4] hover:bg-white/10 cursor-pointer"
                      >
                        Exit Preview
                      </button>
                    </div>
                  </div>
                </div>
              )}

              {/* Slim Vertical Eval Bar ALWAYS on the LEFT of the Chessboard across all devices */}
              <div className="flex items-center" style={{ gap: `${evalBarGapPx}px` }}>
                <EvalBar
                  scoreType={evalBarState.scoreType}
                  scoreWhite={evalBarState.scoreWhite}
                  orientation={settings.orientation}
                  heightPx={computedBoardSizePx}
                  compact={isMobile}
                />

                <ChessBoard
                  fen={previewState?.fen ?? currentFen}
                  orientation={settings.orientation}
                  boardSizePx={computedBoardSizePx}
                  showCoordinates={settings.showCoordinates}
                  showLegalMoves={settings.showLegalMoves && !previewState}
                  showArrows={
                    settings.showArrows &&
                    !previewState &&
                    (!puzzleSession || puzzleSession.status === 'solved')
                  }
                  animationSpeedMs={perfBudget.effectiveAnimationMs}
                  boardTheme={settings.boardTheme}
                  pieceStyle={settings.pieceStyle}
                  lastMove={previewState ? null : lastMove}
                  lastMoveClassification={
                    previewState || puzzleSession ? null : currentLastMoveClassification
                  }
                  engineLines={
                    previewState || (puzzleSession && puzzleSession.status !== 'solved')
                      ? EMPTY_ENGINE_LINES
                      : displayedActiveAnalysis.lines
                  }
                  engineLinesFen={displayedActiveAnalysis.fen}
                  opponentReplyUci={
                    !previewState &&
                    !puzzleSession &&
                    settings.opponentEvalMode === 'responses' &&
                    displayedOpponentAnalysis.fen !== currentFen &&
                    displayedOpponentAnalysis.lines[0]?.bestMoveUci
                      ? displayedOpponentAnalysis.lines[0].bestMoveUci
                      : null
                  }
                  isPreviewing={Boolean(previewState)}
                  isEditorMode={isEditorMode}
                  editorBrush={editorBrush}
                  onEditorSquareClick={handleEditorSquareClick}
                  onMove={handleChessBoardMove}
                />
              </div>

              <div style={{ paddingLeft: `${evalBarOffsetPx}px` }}>
                {renderPlayerStrip(bottomColor)}
              </div>

              {/* Scrollable inline Move Pill Strip + Classification Medallions (directly beneath board, matching video) */}
              <div className="mt-2 space-y-1.5" style={{ paddingLeft: `${evalBarOffsetPx}px` }}>
                <div className="flex items-center gap-1.5 w-full rounded-xl bg-[#181612] border border-white/10 p-1">
                  <button
                    type="button"
                    onClick={() => handleGoToPly(currentPly - 1)}
                    disabled={currentPly === 0 || isEditorMode}
                    className="h-9 w-9 rounded-lg bg-[#D4A84F] hover:bg-[#E0B760] disabled:bg-[#24211C] disabled:text-[#6E675B] text-[#141310] flex items-center justify-center transition-colors cursor-pointer shrink-0"
                    aria-label="Previous move"
                  >
                    <ChevronLeft className="w-5 h-5" />
                  </button>

                  <div className="flex-1 flex items-center gap-1.5 overflow-x-auto no-scrollbar min-w-0 px-0.5">
                    {moves.length === 0 ? (
                      <span className="text-xs text-[#9E9689] px-2 whitespace-nowrap">{gameStatus.label}</span>
                    ) : (
                      visibleMovePills.map(({ mv, mvCls }) => {
                        const isActive = mv.ply === currentPly;
                        return (
                          <button
                            key={`${mv.ply}-${mv.uci}`}
                            type="button"
                            onClick={() => handleGoToPly(mv.ply)}
                            className={`h-8 px-2.5 rounded-lg flex items-center gap-1.5 text-xs font-semibold shrink-0 transition-colors cursor-pointer ${
                              isActive
                                ? 'bg-[#221F18] border border-[#F2C94C] text-[#F7F3EB] shadow-sm'
                                : 'bg-transparent border border-transparent text-[#A89F91] hover:bg-white/6 hover:text-[#F2EDE4]'
                            }`}
                            title={
                              mvCls
                                ? `${mv.san} — ${CLASSIFICATION_META[mvCls].label} (${CLASSIFICATION_META[mvCls].symbol})`
                                : mv.san
                            }
                          >
                            <span className="font-mono-tabular whitespace-nowrap">{mv.san}</span>
                            {mvCls && (
                              <span
                                className="w-5 h-5 rounded-full inline-flex items-center justify-center shrink-0 border border-[#12100C]"
                                style={{
                                  backgroundColor: CLASSIFICATION_META[mvCls].color,
                                }}
                              >
                                <ClassificationIcon classification={mvCls} size={14} inverted />
                              </span>
                            )}
                          </button>
                        );
                      })
                    )}
                  </div>

                  <button
                    type="button"
                    onClick={() => handleGoToPly(currentPly + 1)}
                    disabled={currentPly >= moves.length || isEditorMode}
                    className="h-9 w-9 rounded-lg bg-[#2A251D] hover:bg-[#D4A84F]/25 border border-[#D4A84F]/30 disabled:opacity-35 text-[#F2C94C] flex items-center justify-center transition-colors cursor-pointer shrink-0"
                    aria-label="Next move"
                  >
                    <ChevronRight className="w-5 h-5" />
                  </button>
                </div>

                {/* Opening & Human quick-action row */}
                <div className="flex items-center justify-between gap-2">
                  {currentOpening ? (
                    <button
                      type="button"
                      onClick={() => setActiveTab('openings')}
                      className="h-8 px-2.5 rounded-lg bg-[#1C1A16] border border-[#D4A84F]/25 hover:border-[#F2C94C]/55 text-[11px] text-[#DFD7C8] truncate min-w-0 cursor-pointer transition-colors"
                      title={`${currentOpening.eco} · ${currentOpening.name}`}
                    >
                      <span className="text-[#F2C94C] font-mono font-bold mr-1">{currentOpening.eco}</span>
                      <span>{currentOpening.name}</span>
                    </button>
                  ) : (
                    <span className="text-[11px] text-[#8E8577] truncate">
                      {moves.length === 0 ? 'Starting Position' : `Move ${Math.ceil(currentPly / 2)} · Out of Book`}
                    </span>
                  )}

                  <button
                    type="button"
                    disabled={!humanSuggestion}
                    onClick={handlePlayHumanMove}
                    className="h-8 px-2.5 rounded-lg bg-[#D4A84F]/15 hover:bg-[#D4A84F]/25 border border-[#D4A84F]/55 text-[#F2C94C] text-[11px] font-semibold flex items-center gap-1.5 cursor-pointer disabled:opacity-35 whitespace-nowrap shrink-0 transition-colors"
                    title={humanSuggestion ? `Play human move ${humanSuggestion.san}: ${humanSuggestion.reasoning}` : 'Waiting for engine/book'}
                  >
                    <User className="w-3.5 h-3.5" />
                    <span>{humanSuggestion ? `Human: ${humanSuggestion.san}` : 'Human'}</span>
                  </button>
                </div>
              </div>

              {botLastReasoning && settings.gameMode === 'play_bot' && (
                <div className="pt-1.5 text-[11px] text-[#A89F91]" style={{ paddingLeft: `${evalBarOffsetPx}px` }}>
                  {humanBotEnabled ? `Human · ${humanLevel}` : activeBotMeta.label}:{' '}
                  <span className="text-[#D4A84F]">{botLastReasoning}</span>
                </div>
              )}

              {/* Real Stockfish Evaluation Graph */}
              <div className="pt-2" style={{ paddingLeft: `${evalBarOffsetPx}px` }}>
                <EvalGraph
                  evalHistory={evalHistory}
                  currentPly={currentPly}
                  moveDots={evalMoveDots}
                  onSelectPly={handleGoToPly}
                />
              </div>

              {/* Opening Assistant placed below EvalGraph so appearing/disappearing never jumps the board */}
              <div className="pt-2.5" style={{ paddingLeft: `${evalBarOffsetPx}px` }}>
                <OpeningAssistant
                  detectedOpening={
                    dismissedAssistantId === currentOpening?.id ? null : currentOpening
                  }
                  moveCount={moves.length}
                  onPlayVariation={handlePlayOpening}
                  onDismiss={() => currentOpening && setDismissedAssistantId(currentOpening.id)}
                />
              </div>
            </div>
          </section>

          {/* Mobile / Tablet Portrait collapsible Analysis Drawer toggle (culls heavy panel DOM while playing) */}
          <div className="lg:hidden w-full">
            <button
              type="button"
              onClick={() => setMobilePanelOpen((v) => !v)}
              className="w-full py-2.5 px-4 rounded-xl bg-[#1A1814] border border-white/10 text-xs font-semibold text-[#E6BC64] flex items-center justify-between cursor-pointer"
            >
              <span>{mobilePanelOpen ? 'Hide Panel' : 'Open Engine, Moves & Tools'}</span>
              <span className="text-[11px] text-[#9E9689] capitalize">{activeTab}</span>
            </button>
          </div>

              {/* Right: Grandmaster Sidebar Card */}
          <aside
            className={`w-full rounded-2xl border p-3.5 sm:p-4 flex-col transition-colors duration-300 ${
              mobilePanelOpen ? 'flex' : 'hidden lg:flex'
            } ${
              sidebarCollapsed ? 'lg:hidden' : ''
            } ${
              isEmeraldTheme
                ? 'bg-[#102218]/92 border-[#86B896]/18 shadow-[0_22px_56px_rgba(0,0,0,0.46)]'
                : 'bg-[#1A1814]/95 border-white/10 shadow-[0_22px_56px_rgba(0,0,0,0.46)]'
            }`}
          >
            {/* Compact Live Coach Remark Bar */}
            <div
              className={`mb-3 min-h-[52px] flex items-center gap-3 px-3 py-2 rounded-xl border ${
                isEmeraldTheme
                  ? 'bg-[#163022]/90 border-[#86B896]/22'
                  : 'bg-[#14120F] border-white/10'
              }`}
            >
              <div
                className={`w-9 h-9 rounded-full shrink-0 flex items-center justify-center border ${
                  isEmeraldTheme
                    ? 'bg-[#265038] border-[#8CE099]/40'
                    : 'bg-gradient-to-br from-[#2E271B] to-[#1D1912] border-[#D4A84F]/45'
                }`}
              >
                <div className="w-6 h-6">
                  <ChessPiece
                    type="k"
                    color={sideToMove}
                    className="w-6 h-6"
                  />
                </div>
              </div>
              <p className="text-xs leading-snug text-[#F0EBE1] font-medium line-clamp-2 min-w-0">
                {liveCoachRemark}
              </p>
            </div>

            {/* Primary 6-Destination Sidebar Strip (mirrors top & mobile nav) */}
            <div
              className={`grid grid-cols-6 gap-1 p-1 rounded-xl border mb-2.5 ${
                isEmeraldTheme
                  ? 'bg-[#0B1811] border-[#86B896]/15'
                  : 'bg-[#12110E] border-white/10'
              }`}
            >
              {(
                [
                  { id: 'play', label: 'Play', Icon: Play },
                  { id: 'puzzles', label: 'Puzzles', Icon: Puzzle },
                  { id: 'analysis', label: 'Analysis', Icon: Cpu },
                  { id: 'openings', label: 'Openings', Icon: BookOpen },
                  { id: 'library', label: 'Library', Icon: FolderOpen },
                  { id: 'profile', label: 'Profile', Icon: User },
                ] as const
              ).map(({ id, label, Icon }) => {
                const active = activeNavGroup === id;
                return (
                  <button
                    key={id}
                    type="button"
                    onClick={() => handleSelectNav(id)}
                    className={`flex flex-col items-center justify-center gap-0.5 py-1.5 px-0.5 rounded-lg text-[10px] font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                      active
                        ? 'bg-[#D4A84F] text-[#15130E] shadow-sm'
                        : 'text-[#A89F91] hover:text-[#F2EDE4] hover:bg-white/[0.04]'
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5 shrink-0" />
                    <span>{label}</span>
                  </button>
                );
              })}
            </div>

            {/* Contextual sub-tabs inside Analysis & Profile */}
            {activeNavGroup === 'analysis' && (
              <div className="grid grid-cols-3 gap-1 p-0.5 rounded-lg bg-[#12110E] border border-white/8 mb-3">
                {(
                  [
                    ['analysis', 'Engine', Cpu],
                    ['review', 'Review', Award],
                    ['moves', 'Moves', ListOrdered],
                  ] as const
                ).map(([id, label, Icon]) => (
                  <button
                    key={id}
                    type="button"
                    onClick={() => setActiveTab(id)}
                    className={`flex items-center justify-center gap-1 py-1.5 rounded-md text-[11px] font-semibold cursor-pointer ${
                      activeTab === id
                        ? 'bg-[#2D2922] text-[#E6BC64]'
                        : 'text-[#9E9689] hover:text-[#F2EDE4]'
                    }`}
                  >
                    <Icon className="w-3 h-3" />
                    <span>{label}</span>
                  </button>
                ))}
              </div>
            )}

            {activeNavGroup === 'profile' && (
              <div className="grid grid-cols-2 gap-1 p-0.5 rounded-lg bg-[#12110E] border border-white/8 mb-3">
                {(
                  [
                    ['profile', 'Stats & Profile', User],
                    ['tools', 'Settings & Tools', Wrench],
                  ] as const
                ).map(([id, label, Icon]) => (
                  <button
                    key={id}
                    type="button"
                    onClick={() => setActiveTab(id)}
                    className={`flex items-center justify-center gap-1.5 py-1.5 rounded-md text-[11px] font-semibold cursor-pointer ${
                      activeTab === id
                        ? 'bg-[#2D2922] text-[#E6BC64]'
                        : 'text-[#9E9689] hover:text-[#F2EDE4]'
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5" />
                    <span>{label}</span>
                  </button>
                ))}
              </div>
            )}

            {(activeTab === 'analysis' || activeTab === 'play') && (
              <AnalysisPanel
                engineName={
                  enginePersona === 'human'
                    ? `Human Engine · ${humanLevelMeta.label} (~${humanLevelMeta.approxElo})`
                    : `${engineName}${!engineName.toLowerCase().includes('nnue') ? ' NNUE' : ''}`
                }
                engineError={engineError}
                sideToMove={sideToMove}
                activeAnalysis={displayedActiveAnalysis}
                opponentAnalysis={displayedOpponentAnalysis}
                moveHistory={moves.slice(0, currentPly)}
                openingLabel={currentOpening ? `${currentOpening.eco} ${currentOpening.name}` : 'Out of Book'}
                settings={settings}
                onUpdateSettings={updateSettings}
                onPlayUciSequence={handlePlayUciSequence}
                onPlayHumanMove={handlePlayHumanMove}
                humanSuggestion={humanSuggestion}
                humanLevel={humanLevel}
                onChangeHumanLevel={handleChangeHumanLevel}
                humanBotEnabled={humanBotEnabled}
                onToggleHumanBot={handleToggleHumanBot}
                onPreviewCandidate={handlePreviewCandidate}
                previewLabel={previewState?.label ?? null}
                onClearPreview={handleClearPreview}
                onClearHash={handleClearHash}
                onOpenSettings={handleOpenToolsTab}
                pendingCoachQuestion={pendingCoachQuestion}
                onClearPendingCoachQuestion={handleClearPendingCoachQuestion}
                botThinkingStats={botThinkingStats}
                isPowerSaverActive={isPowerSaverActive}
                performanceMode={performanceMode}
                lastMoveSummary={
                  reviewReport?.reviewedMoves.find((m) => m.ply === currentPly)?.explanation ?? undefined
                }
                onOpenNewGame={() => setNewGameModalOpen(true)}
              />
            )}

            {activeTab === 'openings' && (
              <div className="space-y-4">
                <OpeningTrainer
                  onStartTraining={(op, col) => {
                    handlePlayOpening(op.moves);
                    updateSettings({ gameMode: 'play_bot', playerColor: col, orientation: col });
                    setActiveTab('analysis');
                  }}
                />
                <div className="border-t border-white/8 pt-3">
                  <OpeningExplorer
                    currentOpening={currentOpening}
                    currentFen={currentFen}
                    onPlayOpening={handlePlayOpening}
                    onPlayUciMove={(uci) => handlePlayUciSequence([uci])}
                  />
                </div>
              </div>
            )}

            {activeTab === 'puzzles' && (
              <PuzzlesPanel
                progress={puzzleProgress}
                session={puzzleSession}
                onStartPuzzle={handleStartPuzzle}
                onExitPuzzle={() => {
                  setPuzzleSession(null);
                  setActiveTab('analysis');
                }}
                onShowHint={() =>
                  setPuzzleSession((prev) => (prev ? { ...prev, hintShown: true } : null))
                }
                onRetryPuzzle={() => puzzleSession && handleStartPuzzle(puzzleSession.puzzle)}
                onToggleSavePuzzle={handleToggleSavePuzzle}
                onRevealSolution={handleRevealPuzzleSolution}
              />
            )}

            {activeTab === 'review' && (
              <GameReviewPanel
                report={reviewReport}
                isReviewing={isReviewing}
                progress={reviewProgress}
                reviewDepth={reviewDepth}
                onChangeReviewDepth={setReviewDepth}
                hasMoves={moves.length > 0}
                selectedPly={currentPly}
                openingName={currentOpening ? `${currentOpening.eco} ${currentOpening.name}` : undefined}
                onRunReview={handleRunGameReview}
                onCancelReview={handleCancelReview}
                onJumpToPly={handleGoToPly}
                onPlayBest={(uci) => handlePlayUciSequence([uci])}
                onAskCoach={(q) => {
                  setPendingCoachQuestion(q);
                  setActiveTab('analysis');
                }}
                onTrainWeakness={() => setActiveTab('puzzles')}
              />
            )}

            {activeTab === 'moves' && (
              <MoveHistoryPanel
                moves={moves}
                reviewedMoves={reviewReport?.reviewedMoves}
                liveEvalsByPly={realEvalsByPly}
                currentPly={currentPly}
                canUndo={undoStack.length > 0 || currentPly > 0}
                canRedo={redoStack.length > 0 || currentPly < moves.length}
                onGoToPly={handleGoToPly}
                onUndo={handleUndo}
                onRedo={handleRedo}
                onRestart={handleRestart}
                onFlipBoard={handleFlipBoard}
                onClearBoard={() => handleEnterEditorMode(true, true)}
              />
            )}

            {activeTab === 'library' && (
              <LibraryStatsPanel
                savedGames={savedGames}
                favoritePositions={favoritePositions}
                puzzleProgress={puzzleProgress}
                currentMoveCount={moves.length}
                currentFen={currentFen}
                currentOpeningName={
                  currentOpening ? `${currentOpening.eco} ${currentOpening.name}` : undefined
                }
                currentWhiteAccuracy={reviewReport?.whiteAccuracy}
                currentBlackAccuracy={reviewReport?.blackAccuracy}
                initialSubTab="games"
                onSaveCurrentGame={handleSaveCurrentGame}
                onLoadSavedGame={(g) => {
                  handleImportPgn(g.pgn);
                  setActiveTab('moves');
                }}
                onDeleteSavedGame={(id) =>
                  setSavedGames((prev) => prev.filter((g) => g.id !== id))
                }
                onToggleFavoriteGame={handleToggleFavoriteGame}
                onUpdateGameNotes={handleUpdateGameNotes}
                onSaveFavoritePosition={handleSaveFavoritePosition}
                onLoadFavoritePosition={(fen) => {
                  handleLoadFen(fen);
                  setActiveTab('analysis');
                }}
                onDeleteFavoritePosition={(id) =>
                  setFavoritePositions((prev) => prev.filter((f) => f.id !== id))
                }
              />
            )}

            {activeTab === 'tools' && (
              <ToolsAndSettings
                currentFen={currentFen}
                currentPgn={currentPgn}
                settings={settings}
                isEditorMode={isEditorMode}
                editorBrush={editorBrush}
                editorTurn={editorTurn}
                editorError={editorError}
                onUpdateSettings={updateSettings}
                onLoadFen={handleLoadFen}
                onImportPgn={handleImportPgn}
                onToggleEditorMode={(en) => handleEnterEditorMode(en, false)}
                onSelectEditorBrush={setEditorBrush}
                onClearBoardEmpty={handleClearBoardEmpty}
                onResetBoardStart={handleRestart}
                onSetEditorTurn={handleSetEditorTurn}
                onApplyEditorBoard={handleApplyEditorBoard}
                onTestSound={(kind) => playChessSound(kind, true)}
                performanceBudget={perfBudget}
                deviceCapabilities={deviceCapabilities}
              />
            )}

            {/* Clean Bottom Quick Action Strip */}
            <div
              className={`mt-4 pt-3 border-t grid grid-cols-4 gap-1.5 ${
                isEmeraldTheme ? 'border-[#86B896]/15' : 'border-white/10'
              }`}
            >
              <button
                type="button"
                onClick={() => setActiveTab('tools')}
                className="flex flex-col items-center justify-center gap-1 py-2 rounded-lg hover:bg-white/[0.06] text-[11px] font-medium text-[#D6D0C6] cursor-pointer"
              >
                <Settings className="w-4 h-4" />
                <span>Options</span>
              </button>
              <button
                type="button"
                onClick={handleRestart}
                className="flex flex-col items-center justify-center gap-1 py-2 rounded-lg hover:bg-white/[0.06] text-[11px] font-medium text-[#D6D0C6] cursor-pointer"
              >
                <RotateCcw className="w-4 h-4" />
                <span>New</span>
              </button>
              <button
                type="button"
                disabled={!bestMoveCard}
                onClick={() => {
                  if (bestMoveCard) handlePlayUciSequence([bestMoveCard.uci]);
                }}
                className="flex flex-col items-center justify-center gap-1 py-2 rounded-lg hover:bg-[#D4A84F]/12 disabled:opacity-35 text-[11px] font-semibold text-[#E6BC64] cursor-pointer"
                title={bestMoveCard ? `Play hint: ${bestMoveCard.san}` : 'Waiting for Stockfish'}
              >
                <Lightbulb className="w-4 h-4" />
                <span>Hint</span>
              </button>
              <button
                type="button"
                disabled={undoStack.length === 0 && currentPly === 0}
                onClick={handleUndo}
                className="flex flex-col items-center justify-center gap-1 py-2 rounded-lg hover:bg-white/[0.06] disabled:opacity-35 text-[11px] font-medium text-[#D6D0C6] cursor-pointer"
              >
                <Undo2 className="w-4 h-4" />
                <span>Undo</span>
              </button>
            </div>
          </aside>
        </div>
        )}
      </main>

      {/* Fixed Mobile / Tablet-Portrait Bottom Navigation Bar (safe-area aware, no backdrop blur for mobile FPS) */}
      <nav
        aria-label="Primary navigation"
        className="lg:hidden fixed bottom-0 inset-x-0 z-30 border-t border-white/10 bg-[#14120F] pb-[env(safe-area-inset-bottom)]"
      >
        <div className="grid grid-cols-6 max-w-lg mx-auto">
          {(
            [
              { id: 'play', label: 'Play', Icon: Play },
              { id: 'puzzles', label: 'Puzzles', Icon: Puzzle },
              { id: 'analysis', label: 'Analysis', Icon: Cpu },
              { id: 'openings', label: 'Openings', Icon: BookOpen },
              { id: 'library', label: 'Library', Icon: FolderOpen },
              { id: 'profile', label: 'Profile', Icon: User },
            ] as const
          ).map(({ id, label, Icon }) => {
            const active = activeNavGroup === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => {
                  handleSelectNav(id);
                  if (id !== 'profile') setMobilePanelOpen(true);
                }}
                className={`flex flex-col items-center justify-center gap-0.5 py-2.5 text-[10px] font-semibold cursor-pointer ${
                  active ? 'text-[#E6BC64]' : 'text-[#9E9689]'
                }`}
              >
                <Icon className="w-4 h-4" />
                <span>{label}</span>
              </button>
            );
          })}
        </div>
      </nav>

      <NewGameModal
        isOpen={newGameModalOpen}
        settings={settings}
        onClose={() => setNewGameModalOpen(false)}
        onStartMatch={handleStartConfiguredMatch}
        onApplyStyleOnly={(botStyle, botElo) => {
          updateSettings({ botStyle, botElo, humanBotEnabled: false });
        }}
      />
    </div>
  );
}
