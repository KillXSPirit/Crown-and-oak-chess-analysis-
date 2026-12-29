export type PieceColor = 'w' | 'b';
export type PieceType = 'p' | 'n' | 'b' | 'r' | 'q' | 'k';

export interface BoardPiece {
  type: PieceType;
  color: PieceColor;
}

export interface MoveRecord {
  ply: number;
  san: string;
  uci: string;
  from: string;
  to: string;
  color: PieceColor;
  fenBefore: string;
  fenAfter: string;
  captured?: PieceType;
  promotion?: PieceType;
  flags: string;
  comment?: string;
  annotation?: string;
}

export interface EnginePVMove {
  uci: string;
  san: string;
  fenAfter: string;
}

export interface EngineLine {
  multipv: number; // 1, 2, 3...
  depth: number;
  seldepth: number;
  scoreType: 'cp' | 'mate';
  /** Score normalized from White's perspective (+ favors White, - favors Black) */
  scoreWhite: number;
  /** Raw score from side-to-move perspective */
  scoreSide: number;
  nodes: number;
  nps: number;
  wdl?: [number, number, number]; // win, draw, loss in permille from side to move
  pvUci: string[];
  pvMoves: EnginePVMove[];
  bestMoveUci: string;
  bestMoveSan: string;
  /** Populated when Engine Persona is switched to Human Engine */
  humanNote?: string;
  humanLikelihood?: number;
  /** Populated when Stockfish Analyze Engine uses a non-universal strategic mode */
  styleNote?: string;
}

export type EngineSearchStatus = 'idle' | 'searching' | 'completed' | 'interrupted' | 'timed_out' | 'error';

export interface SideAnalysis {
  color: PieceColor;
  fen: string;
  depth: number;
  seldepth: number;
  targetDepth: number;
  nodes: number;
  nps: number;
  elapsedMs: number;
  status: EngineSearchStatus;
  isSearching: boolean;
  unavailableReason?: string;
  lines: EngineLine[];
}

export interface RealMoveEval {
  ply: number;
  fen?: string;
  scoreType: 'cp' | 'mate';
  scoreWhite: number;
  bestMoveUci?: string;
  bestMoveSan?: string;
  secondBestScoreType?: 'cp' | 'mate';
  secondBestScoreWhite?: number;
  secondBestMoveSan?: string;
  depth: number;
  seldepth?: number;
  nodes?: number;
  confidence?: 'high' | 'medium' | 'low';
  pvSan?: string[];
  pvUci?: string[];
  isUnstable?: boolean;
  legalMovesCount?: number;
  candidateCount?: number;
}

export type MoveClassification =
  | 'book'
  | 'brilliant'
  | 'great'
  | 'best'
  | 'excellent'
  | 'strong_tactical'
  | 'good'
  | 'interesting'
  | 'only_move'
  | 'forced'
  | 'drawing_move'
  | 'game_changing'
  | 'neutral'
  | 'dubious'
  | 'inaccuracy'
  | 'mistake'
  | 'blunder'
  | 'missed_win'
  | 'missed_mate'
  | 'uncertain';

export type SacrificeType =
  | 'pawn'
  | 'exchange'
  | 'knight'
  | 'bishop'
  | 'rook'
  | 'queen'
  | 'greek_gift'
  | 'king_attack'
  | 'deflection'
  | 'clearance'
  | 'temporary'
  | 'positional'
  | 'long_term';

export type SacrificeVerdict =
  | 'sound'
  | 'winning'
  | 'speculative'
  | 'unsound'
  | 'forced'
  | 'drawing_resource';

export interface SacrificeAnalysis {
  isSacrifice: boolean;
  pieceType?: Exclude<PieceType, 'k'>;
  capturedType?: PieceType;
  materialLostCp: number;
  types: SacrificeType[];
  verdict: SacrificeVerdict;
  title: string;
  compensationFactors: string[];
  metrics: {
    kingExposureDelta: number; // + means opponent king more exposed
    activityDelta: number; // + means mover gained mobility
    developmentDelta: number;
    passedPawnPotential: boolean;
    givesCheck: boolean;
    isTemporary: boolean;
    evalAfterCp: number;
    winProbLoss: number;
  };
  explanation: string;
}

export type BotPlayingStyle =
  | 'universal'
  | 'aggressive'
  | 'defensive'
  | 'positional'
  | 'tactical'
  | 'creative'
  | 'strategic'
  | 'counterattacking'
  | 'endgame_specialist'
  | 'solid';

export interface BotThinkingStats {
  depth: number;
  seldepth: number;
  targetDepth: number;
  nodes: number;
  nps: number;
  elapsedMs: number;
  scoreType: 'cp' | 'mate';
  scoreWhite: number;
  pvSan: string[];
  bestMoveSan: string;
  targetElo: number;
  style: BotPlayingStyle;
  isBook: boolean;
}

export type OpponentEvalMode = 'responses' | 'threats';
export type GameMode = 'analysis' | 'play_bot' | 'local_2p' | 'train_opening' | 'puzzle' | 'endgame';
export type AppSection =
  | 'home'
  | 'play'
  | 'analysis'
  | 'review'
  | 'openings'
  | 'repertoire'
  | 'puzzles'
  | 'training'
  | 'endgames'
  | 'library'
  | 'stats'
  | 'settings';

export type BoardThemeId =
  | 'classic_green'
  | 'emerald_marble'
  | 'walnut_oak'
  | 'mahogany'
  | 'obsidian'
  | 'tournament_green'
  | 'marble'
  | 'midnight';

export type PieceStyleId = 'staunton' | 'classic' | 'minimal';
export type AppTheme = 'dark' | 'light';
export type AccentColor = 'gold' | 'emerald' | 'slate' | 'amber';
export type GameVariant = 'standard' | 'chess960';

export type TimeControlId =
  | 'untimed'
  | 'bullet_1_0'
  | 'blitz_3_2'
  | 'blitz_5_0'
  | 'rapid_10_0'
  | 'classical_30_0';

export interface ClockState {
  whiteMs: number;
  blackMs: number;
  incrementMs: number;
  running: boolean;
  activeColor: PieceColor;
  flaggedColor: PieceColor | null;
}

export type AnnotationColor = 'gold' | 'green' | 'red' | 'blue';

export interface BoardArrowAnnotation {
  from: string;
  to: string;
  color: AnnotationColor;
}

export interface SquareAnnotation {
  square: string;
  color: AnnotationColor;
}

export interface PremoveState {
  from: string;
  to: string;
  promotion?: PieceType;
}

export interface AppSettings {
  theme: AppTheme;
  accentColor: AccentColor;
  orientation: 'white' | 'black';
  boardSize: number; // 0 = auto fit, or 320..760 px
  showCoordinates: boolean;
  showLegalMoves: boolean;
  showArrows: boolean;
  soundEnabled: boolean;
  soundVolume: number; // 0..100
  animationSpeedMs: number; // 0 | 100 | 160 | 260
  phonkCutscenes: boolean;
  blindfoldMode: boolean;
  premoveEnabled: boolean;
  blunderPrevention: boolean;
  engineEnabled: boolean;
  engineDepth: number; // 1..30
  engineMoveTimeMs: number; // 0 = use depth, else ms
  engineInfinite: boolean;
  engineThreads: number; // UI setting (single-thread lite WASM uses 1)
  multiPv: number; // 1..3
  hashMb: number; // 16 | 32 | 64 | 128
  showWdl: boolean;
  opponentEvalMode: OpponentEvalMode;
  gameMode: GameMode;
  gameVariant: GameVariant;
  timeControl: TimeControlId;
  botElo: number; // 800..3200
  botStyle: BotPlayingStyle;
  /** Analyze engine strategic mode (applied to user's live Stockfish analysis & arrows) */
  engineStyle?: BotPlayingStyle;
  /** 0 = Full Stockfish strength (3200+), or 800..3100 calibrated Elo for analysis */
  engineEloLimit?: number;
  playerColor: 'white' | 'black';
  boardTheme: BoardThemeId;
  pieceStyle: PieceStyleId;
  adaptiveDepth: boolean;
  humanBotEnabled?: boolean;
  humanLevel?: 'casual' | 'club' | 'master' | 'gm';
  suggestionSource?: 'engine' | 'human';
  enginePersona?: 'stockfish' | 'human';
  powerSaverMode?: 'auto' | 'on' | 'off';
  performanceMode?: PerformanceMode;
  engineWorkload?: EngineWorkload;
  animationQuality?: AnimationQuality;
  reducedEffects?: boolean;
  botMoveTimeMs?: number; // 0 = auto calibrated by ELO
}

export type PerformanceMode = 'battery_saver' | 'balanced' | 'performance' | 'automatic';
export type EngineWorkload = 'eco' | 'balanced' | 'max';
export type AnimationQuality = 'full' | 'reduced' | 'off';

export type OpeningCategory = 'All' | '1. e4' | '1. d4' | 'Gambits' | 'Defences';

export interface OpeningVariation {
  id: string;
  openingGroup: string;
  name: string;
  eco: string;
  category: Exclude<OpeningCategory, 'All'>;
  moves: string[]; // SAN moves
  description: string;
  keyIdeas: string[];
  traps?: string[];
  commonMistakes?: string[];
  /** Computed final FEN for instant matching */
  finalFen?: string;
}

export interface SavedGame {
  id: string;
  title: string;
  white: string;
  black: string;
  result: '1-0' | '0-1' | '1/2-1/2' | '*';
  date: string;
  event?: string;
  eco?: string;
  openingName?: string;
  pgn: string;
  initialFen: string;
  movesCount: number;
  whiteAccuracy?: number;
  blackAccuracy?: number;
  blunders?: number;
  tags: string[];
  notes?: string;
  createdAt: number;
  opponentElo?: number;
  playerSide?: PieceColor | 'both';
  favorite?: boolean;
  durationSec?: number;
  endReason?: 'checkmate' | 'timeout' | 'stalemate' | 'draw' | 'resignation' | 'unknown';
  ratingCategory?: Exclude<RatingCategory, 'puzzles'>;
  ratingDelta?: number;
  classificationCounts?: Record<string, number>;
  reviewAccuracyPhase?: {
    opening?: number | null;
    middlegame?: number | null;
    endgame?: number | null;
  };
  reviewDepth?: number;
}

export type RatingCategory = 'bullet' | 'blitz' | 'rapid' | 'classical' | 'puzzles';

export interface RatingPoint {
  rating: number;
  delta: number;
  timestamp: number;
  gameId?: string;
  opponentElo?: number;
}

export interface RatingBucket {
  current: number;
  peak: number;
  games: number;
  wins: number;
  losses: number;
  draws: number;
  history: RatingPoint[];
}

export type PlayerRatings = Record<Exclude<RatingCategory, 'puzzles'>, RatingBucket>;

export interface PlayerProfile {
  username: string;
  createdAt: number;
  ratings: PlayerRatings;
  ratedGameKeys: string[];
}

export interface RepertoireLine {
  id: string;
  color: PieceColor;
  name: string;
  eco?: string;
  moves: string[]; // SAN
  notes: string;
  tags: string[];
  updatedAt: number;
}

export interface PuzzleItem {
  id: string;
  title: string;
  fen: string;
  solutionUci: string[];
  rating: number;
  category: 'tactic' | 'checkmate' | 'endgame' | 'defense' | 'opening';
  themes: string[];
  explanation: string;
}

export interface PuzzleSolveEntry {
  puzzleId: string;
  title: string;
  san: string;
  ratingDelta: number;
  solved: boolean;
  elapsedSec: number;
  theme: string;
  timestamp: number;
}

export interface PuzzleProgress {
  rating: number;
  solvedIds: string[];
  failedIds: string[];
  savedIds: string[];
  streak: number;
  bestStreak: number;
  lastAttemptDate: string;
  themeStats: Record<string, { attempts: number; solved: number }>;
  recentSolves?: PuzzleSolveEntry[];
}

export interface FavoritePosition {
  id: string;
  label: string;
  fen: string;
  note?: string;
  openingName?: string;
  createdAt: number;
}

export interface AnalysisHistoryItem {
  id: string;
  label: string;
  fen: string;
  evalLabel: string;
  bestMoveSan?: string;
  openingName?: string;
  timestamp: number;
}

export type SidebarTab =
  | 'play'
  | 'analysis'
  | 'openings'
  | 'puzzles'
  | 'review'
  | 'moves'
  | 'library'
  | 'profile'
  | 'tools';
