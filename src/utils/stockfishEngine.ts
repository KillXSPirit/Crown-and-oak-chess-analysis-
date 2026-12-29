import { Chess, type Square } from 'chess.js';
import type { EngineLine, EnginePVMove, EngineSearchStatus, PieceColor, PieceType } from '../types/chess';

export interface WorkerSearchRequest {
  fen: string;
  depth: number; // Supports true 1..30
  movetimeMs?: number;
  infinite?: boolean;
  multiPv: number;
  hashMb: number;
  showWdl: boolean;
  limitStrength?: boolean;
  elo?: number;
  skillLevel?: number;
  /** Adaptive UI throttle override (ms). Defaults to 145ms on touch/mobile, 90ms on desktop. */
  throttleMs?: number;
  /** If true, seed immediately from LRU cache when a sufficient-depth entry already exists. */
  allowCacheSeed?: boolean;
  onUpdate: (
    lines: EngineLine[],
    depth: number,
    seldepth: number,
    nodes: number,
    nps: number,
    elapsedMs: number,
    status: EngineSearchStatus,
    fen: string
  ) => void;
  onBestMove?: (bestMoveUci: string, fen: string) => void;
  onError?: (err: string) => void;
}

export interface SingleEvalResult {
  fen: string;
  scoreType: 'cp' | 'mate';
  scoreWhite: number;
  bestMoveUci: string;
  bestMoveSan: string;
  secondBestScoreType?: 'cp' | 'mate';
  secondBestScoreWhite?: number;
  secondBestMoveSan?: string;
  depth: number;
  seldepth: number;
  nodes: number;
  elapsedMs: number;
  confidence: 'high' | 'medium' | 'low';
  isUnstable: boolean;
  timedOut: boolean;
  pvSan: string[];
  pvUci: string[];
  lines: EngineLine[];
}

export interface StockfishEloConfig {
  limitStrength: boolean;
  uciElo: number;
  skillLevel: number;
  suggestedDepth: number;
  /** Soft calibrated search-time budget (ms) so 1000 Elo feels quick/natural and 2800+ thinks deeply. */
  moveTimeMs: number;
  /** Candidate moves inspected for style/humanization at this rating. */
  multiPv: number;
  /** Max centipawn gap from top engine move allowed for personality/realism selection. */
  cpTolerance: number;
  /** Max opening ply where book knowledge applies (0 for beginners). */
  bookMaxPly: number;
  /** Controlled non-random inaccuracy tendency (0 = pure top play, higher = realistic club mistakes). */
  mistakeWeight: number;
  /** Extra depth bonus when entering a simplified endgame. */
  endgameDepthBonus: number;
  /** 0..1 scaling factor for how strictly positional bonuses align with engine accuracy. */
  positionalAccuracy: number;
}

interface RawUciInfo {
  multipv: number;
  depth: number;
  seldepth: number;
  scoreType: 'cp' | 'mate';
  scoreWhite: number;
  scoreSide: number;
  nodes: number;
  nps: number;
  wdl?: [number, number, number];
  pvUci: string[];
}

function detectLowPowerDevice(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    const coarse = window.matchMedia?.('(pointer: coarse)').matches ?? false;
    const narrow = window.innerWidth < 768;
    const cores = typeof navigator !== 'undefined' ? navigator.hardwareConcurrency || 4 : 4;
    return coarse || narrow || cores <= 4;
  } catch {
    return false;
  }
}

const DEFAULT_THROTTLE_MS = detectLowPowerDevice() ? 145 : 90;
/** Bounded LRU cache keyed by complete FEN + hashMb + multiPv + depth */
const EVAL_CACHE_LIMIT = detectLowPowerDevice() ? 160 : 380;
const evalCache = new Map<string, SingleEvalResult>();

function uciLineToPvMoves(fen: string, pvUci: string[], maxMoves = 10): EnginePVMove[] {
  const result: EnginePVMove[] = [];
  let chess: Chess;
  try {
    chess = new Chess(fen);
  } catch {
    return result;
  }

  for (let i = 0; i < Math.min(pvUci.length, maxMoves); i++) {
    const uci = pvUci[i];
    if (!uci || uci.length < 4) break;
    const from = uci.slice(0, 2) as Square;
    const to = uci.slice(2, 4) as Square;
    const promotion = uci.length > 4 ? (uci[4] as PieceType) : undefined;
    try {
      const move = chess.move({ from, to, promotion });
      if (!move) break;
      result.push({
        uci,
        san: move.san,
        fenAfter: chess.fen(),
      });
    } catch {
      break;
    }
  }
  return result;
}

function parseRawUciInfo(
  line: string,
  sideToMove: PieceColor
): RawUciInfo | null {
  if (!line.startsWith('info ') || !line.includes(' pv ')) return null;
  if (line.includes('lowerbound') || line.includes('upperbound')) return null;

  const tokens = line.split(/\s+/);
  let depth = 0;
  let seldepth = 0;
  let multipv = 1;
  let scoreType: 'cp' | 'mate' = 'cp';
  let scoreSide = 0;
  let nodes = 0;
  let nps = 0;
  let wdl: [number, number, number] | undefined;
  let pvStartIdx = -1;

  for (let i = 1; i < tokens.length; i++) {
    const tok = tokens[i];
    if (tok === 'depth' && tokens[i + 1]) {
      depth = parseInt(tokens[++i], 10) || 0;
    } else if (tok === 'seldepth' && tokens[i + 1]) {
      seldepth = parseInt(tokens[++i], 10) || 0;
    } else if (tok === 'multipv' && tokens[i + 1]) {
      multipv = parseInt(tokens[++i], 10) || 1;
    } else if (tok === 'score' && tokens[i + 1] && tokens[i + 2]) {
      const kind = tokens[++i];
      const val = parseInt(tokens[++i], 10) || 0;
      scoreType = kind === 'mate' ? 'mate' : 'cp';
      scoreSide = val;
    } else if (tok === 'nodes' && tokens[i + 1]) {
      nodes = parseInt(tokens[++i], 10) || 0;
    } else if (tok === 'nps' && tokens[i + 1]) {
      nps = parseInt(tokens[++i], 10) || 0;
    } else if (tok === 'wdl' && tokens[i + 3]) {
      const w = parseInt(tokens[++i], 10) || 0;
      const d = parseInt(tokens[++i], 10) || 0;
      const l = parseInt(tokens[++i], 10) || 0;
      wdl = [w, d, l];
    } else if (tok === 'pv') {
      pvStartIdx = i + 1;
      break;
    }
  }

  if (pvStartIdx === -1 || pvStartIdx >= tokens.length) return null;

  const pvUci = tokens.slice(pvStartIdx);
  const scoreWhite = sideToMove === 'w' ? scoreSide : -scoreSide;

  return {
    multipv,
    depth,
    seldepth,
    scoreType,
    scoreWhite,
    scoreSide,
    nodes,
    nps,
    wdl,
    pvUci,
  };
}

function makeCacheKey(fen: string, depth: number, multiPv: number, hashMb: number): string {
  return `${fen.trim()}|d${depth}|mpv${multiPv}|h${hashMb}`;
}

export function getCachedEval(
  fen: string,
  minDepth: number,
  minMultiPv = 1,
  hashMb?: number
): SingleEvalResult | null {
  const clean = fen.trim();
  const prefix = `${clean}|`;
  let best: SingleEvalResult | null = null;
  let bestKey: string | null = null;
  for (const [key, val] of evalCache.entries()) {
    if (
      key.startsWith(prefix) &&
      val.depth >= minDepth &&
      val.lines.length >= minMultiPv &&
      (hashMb === undefined || key.endsWith(`|h${hashMb}`))
    ) {
      if (!best || val.depth > best.depth) {
        best = val;
        bestKey = key;
      }
    }
  }
  if (best && bestKey) {
    // Refresh true LRU recency using the actual matched map key
    evalCache.delete(bestKey);
    evalCache.set(bestKey, best);
  }
  return best;
}

export function pruneEvalCache(maxEntries: number): number {
  const cap = Math.max(20, Math.round(maxEntries));
  let removed = 0;
  while (evalCache.size > cap) {
    const oldest = evalCache.keys().next().value;
    if (!oldest) break;
    evalCache.delete(oldest);
    removed += 1;
  }
  return removed;
}

export function clearEvalCache(): void {
  evalCache.clear();
}

export function getEvalCacheStats(): { size: number; limit: number } {
  return { size: evalCache.size, limit: EVAL_CACHE_LIMIT };
}

export function cacheEvalResult(result: SingleEvalResult, multiPv: number, hashMb: number): void {
  const key = makeCacheKey(result.fen, result.depth, multiPv, hashMb);
  if (evalCache.has(key)) evalCache.delete(key);
  evalCache.set(key, result);
  while (evalCache.size > EVAL_CACHE_LIMIT) {
    const oldest = evalCache.keys().next().value;
    if (!oldest) break;
    evalCache.delete(oldest);
  }
}

export class StockfishWorkerClient {
  private worker: Worker | null = null;
  private isReady = false;
  private isSearching = false;
  private waitingForReadyOk = false;
  private waitingForStopBestMove = false;
  private engineName = 'Stockfish WASM';
  private supportedOptions = new Set<string>();
  private supportsNnue = false;
  private pendingJob: WorkerSearchRequest | null = null;
  private activeJob: (WorkerSearchRequest & { searchId: number; startedAt: number }) | null = null;
  private searchSeq = 0;
  private rawLinesMap = new Map<number, RawUciInfo>();
  private parsedLinesCache = new Map<number, { raw: RawUciInfo; parsed: EngineLine }>();
  private flushTimer: number | null = null;
  private lastFlushAt = 0;
  private lastActivityAt = Date.now();
  private maxDepthSeen = 0;
  private maxSelDepthSeen = 0;
  private lastNodes = 0;
  private lastNps = 0;
  private lastMultiPv = -1;
  private lastHash = -1;
  private lastWdl: boolean | null = null;
  private lastLimitStrength: boolean | null = null;
  private lastElo: number | null = null;
  private lastSkill: number | null = null;
  private lastSentCommand = '';
  private crashCount = 0;
  private onEngineNameCallback?: (name: string) => void;
  private onStatusCallback?: (status: EngineSearchStatus, detail?: string) => void;

  constructor(
    onEngineName?: (name: string) => void,
    onStatus?: (status: EngineSearchStatus, detail?: string) => void
  ) {
    this.onEngineNameCallback = onEngineName;
    this.onStatusCallback = onStatus;
    this.initWorker();
  }

  public getLastSentCommand(): string {
    return this.lastSentCommand;
  }

  public getLastActivityAt(): number {
    return this.lastActivityAt;
  }

  public isBusy(): boolean {
    return this.isSearching || this.waitingForStopBestMove || this.pendingJob !== null;
  }

  public isAlive(): boolean {
    return this.worker !== null;
  }

  public hasNnueSupport(): boolean {
    return this.supportsNnue;
  }

  public getSupportedOptions(): string[] {
    return Array.from(this.supportedOptions);
  }

  private clearFlushTimer(): void {
    if (this.flushTimer !== null) {
      window.clearTimeout(this.flushTimer);
      this.flushTimer = null;
    }
  }

  private resetCachedOptions(): void {
    this.lastMultiPv = -1;
    this.lastHash = -1;
    this.lastWdl = null;
    this.lastLimitStrength = null;
    this.lastElo = null;
    this.lastSkill = null;
  }

  private initWorker(): void {
    try {
      this.worker = new Worker('/stockfish/stockfish-19-lite-single.js');
      this.isReady = false;
      this.isSearching = false;
      this.waitingForReadyOk = false;
      this.waitingForStopBestMove = false;
      this.supportedOptions.clear();
      this.supportsNnue = false;
      this.resetCachedOptions();
      this.lastActivityAt = Date.now();

      this.worker.onmessage = (e: MessageEvent<string>) => {
        const line = typeof e.data === 'string' ? e.data.trim() : '';
        if (!line) return;
        this.handleMessage(line);
      };

      this.worker.onerror = (err) => {
        const msg = err.message || 'Stockfish WASM worker encountered an error.';
        this.clearFlushTimer();
        this.onStatusCallback?.('error', msg);
        this.activeJob?.onError?.(msg);
        this.pendingJob?.onError?.(msg);
        this.isSearching = false;
        this.waitingForStopBestMove = false;

        if (this.crashCount < 2) {
          this.crashCount += 1;
          this.restart();
        }
      };

      this.worker.postMessage('uci');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to start Stockfish worker.';
      this.onStatusCallback?.('error', msg);
      this.activeJob?.onError?.(msg);
    }
  }

  public restart(): void {
    const resumeJob = this.pendingJob ?? this.activeJob;
    this.clearFlushTimer();
    this.worker?.terminate();
    this.worker = null;
    this.activeJob = null;
    this.pendingJob = resumeJob;
    this.waitingForStopBestMove = false;
    this.initWorker();
  }

  public clearHash(): void {
    if (this.worker && this.isReady && !this.isSearching) {
      if (this.supportedOptions.size === 0 || this.supportedOptions.has('clear hash')) {
        this.worker.postMessage('setoption name Clear Hash');
      }
      this.waitingForReadyOk = true;
      this.worker.postMessage('isready');
      this.lastActivityAt = Date.now();
    }
  }

  public newGame(): void {
    if (this.worker && this.isReady) {
      this.clearFlushTimer();
      this.activeJob = null;
      this.pendingJob = null;
      if (this.isSearching) {
        this.worker.postMessage('stop');
        this.waitingForStopBestMove = true;
        this.isSearching = false;
      }
      this.worker.postMessage('ucinewgame');
      this.waitingForReadyOk = true;
      this.worker.postMessage('isready');
      this.lastActivityAt = Date.now();
    }
  }

  private buildSortedParsedLines(fen: string): EngineLine[] {
    const result: EngineLine[] = [];
    for (const raw of this.rawLinesMap.values()) {
      const cached = this.parsedLinesCache.get(raw.multipv);
      if (cached && cached.raw === raw) {
        result.push(cached.parsed);
        continue;
      }
      const pvMoves = uciLineToPvMoves(fen, raw.pvUci, 10);
      if (pvMoves.length === 0) continue;
      const parsed: EngineLine = {
        multipv: raw.multipv,
        depth: raw.depth,
        seldepth: raw.seldepth,
        scoreType: raw.scoreType,
        scoreWhite: raw.scoreWhite,
        scoreSide: raw.scoreSide,
        nodes: raw.nodes,
        nps: raw.nps,
        wdl: raw.wdl,
        pvUci: raw.pvUci,
        pvMoves,
        bestMoveUci: pvMoves[0].uci,
        bestMoveSan: pvMoves[0].san,
      };
      this.parsedLinesCache.set(raw.multipv, { raw, parsed });
      result.push(parsed);
    }
    return result.sort((a, b) => a.multipv - b.multipv);
  }

  private flushSearchUpdate(status: EngineSearchStatus): void {
    this.clearFlushTimer();
    const jobRef = this.activeJob;
    if (!jobRef) return;
    this.lastFlushAt = performance.now();
    const sorted = this.buildSortedParsedLines(jobRef.fen);
    if (sorted.length === 0 && status === 'searching') return;
    jobRef.onUpdate(
      sorted,
      this.maxDepthSeen,
      this.maxSelDepthSeen,
      this.lastNodes,
      this.lastNps,
      Date.now() - jobRef.startedAt,
      status,
      jobRef.fen
    );
  }

  private scheduleSearchFlush(): void {
    const jobRef = this.activeJob;
    const throttleMs = jobRef?.throttleMs ?? DEFAULT_THROTTLE_MS;
    const now = performance.now();
    const elapsed = now - this.lastFlushAt;
    if (elapsed >= throttleMs) {
      this.flushSearchUpdate('searching');
      return;
    }
    if (this.flushTimer === null) {
      const wait = Math.max(16, throttleMs - elapsed);
      this.flushTimer = window.setTimeout(() => {
        this.flushTimer = null;
        if (this.activeJob && !this.pendingJob && this.isSearching) {
          this.flushSearchUpdate('searching');
        }
      }, wait);
    }
  }

  private handleMessage(line: string): void {
    if (line.startsWith('id name ')) {
      this.engineName = line.slice(8).trim();
      this.onEngineNameCallback?.(this.engineName);
      return;
    }

    if (line.startsWith('option name ')) {
      const typeIdx = line.indexOf(' type ');
      const optName = (typeIdx > 12 ? line.slice(12, typeIdx) : line.slice(12)).trim().toLowerCase();
      if (optName) {
        this.supportedOptions.add(optName);
        if (optName === 'evalfile' || optName === 'use nnue') {
          this.supportsNnue = true;
        }
      }
      return;
    }

    if (line === 'uciok') {
      this.worker?.postMessage('isready');
      return;
    }

    if (line === 'readyok') {
      this.isReady = true;
      this.waitingForReadyOk = false;
      this.waitingForStopBestMove = false;
      this.lastActivityAt = Date.now();
      this.onStatusCallback?.('idle');
      if (this.pendingJob && !this.isSearching) {
        const job = this.pendingJob;
        this.pendingJob = null;
        this.launchJob(job);
      }
      return;
    }

    if (line.startsWith('bestmove ')) {
      const wasWaitingStop = this.waitingForStopBestMove;
      this.isSearching = false;
      this.waitingForStopBestMove = false;
      this.clearFlushTimer();
      this.lastActivityAt = Date.now();
      const bestMoveUci = line.split(/\s+/)[1];

      // Strictly discard bestmove if we stopped an old job to run a pending job
      if (this.pendingJob) {
        if (!this.waitingForReadyOk) {
          this.waitingForReadyOk = true;
          this.worker?.postMessage('isready');
        }
        return;
      }

      if (this.activeJob && !wasWaitingStop) {
        const jobRef = this.activeJob;
        const elapsedMs = Date.now() - jobRef.startedAt;
        const sorted = this.buildSortedParsedLines(jobRef.fen);
        const reached = this.maxDepthSeen >= jobRef.depth || jobRef.infinite || !!jobRef.movetimeMs;
        const status: EngineSearchStatus = reached ? 'completed' : 'interrupted';
        this.onStatusCallback?.(status);

        // Cache completed full-strength analysis for fast reuse on revisit (prevents redundant CPU/heat!)
        if (
          status === 'completed' &&
          !jobRef.limitStrength &&
          (jobRef.skillLevel ?? 20) >= 20 &&
          sorted.length > 0 &&
          this.maxDepthSeen >= 6
        ) {
          const top = sorted[0];
          const second = sorted[1];
          cacheEvalResult(
            {
              fen: jobRef.fen,
              scoreType: top.scoreType,
              scoreWhite: top.scoreWhite,
              bestMoveUci: top.bestMoveUci,
              bestMoveSan: top.bestMoveSan,
              secondBestScoreType: second?.scoreType,
              secondBestScoreWhite: second?.scoreWhite,
              secondBestMoveSan: second?.bestMoveSan,
              depth: this.maxDepthSeen,
              seldepth: this.maxSelDepthSeen,
              nodes: this.lastNodes,
              elapsedMs,
              confidence: this.maxDepthSeen >= 13 ? 'high' : this.maxDepthSeen >= 8 ? 'medium' : 'low',
              isUnstable: false,
              timedOut: false,
              pvSan: top.pvMoves.map((p) => p.san),
              pvUci: top.pvUci,
              lines: sorted,
            },
            Math.max(1, jobRef.multiPv),
            jobRef.hashMb
          );
        }

        const cbJob = this.activeJob;
        // Clear activeJob before invoking callbacks so synchronous restarts won't be wiped
        this.activeJob = null;
        cbJob.onUpdate(
          sorted,
          this.maxDepthSeen,
          this.maxSelDepthSeen,
          this.lastNodes,
          this.lastNps,
          elapsedMs,
          status,
          cbJob.fen
        );
        if (bestMoveUci && bestMoveUci !== '(none)') {
          cbJob.onBestMove?.(bestMoveUci, cbJob.fen);
        }
      }
      return;
    }

    // Drop ANY info line if we are waiting for stop/readyok or switching positions
    if (
      this.activeJob &&
      !this.pendingJob &&
      !this.waitingForReadyOk &&
      !this.waitingForStopBestMove &&
      line.startsWith('info ')
    ) {
      const jobRef = this.activeJob;
      const sideToMove = (jobRef.fen.split(' ')[1] as PieceColor) || 'w';
      const parsed = parseRawUciInfo(line, sideToMove);
      if (!parsed) return;

      const existing = this.rawLinesMap.get(parsed.multipv);
      if (!existing || parsed.depth >= existing.depth) {
        this.rawLinesMap.set(parsed.multipv, parsed);
      }
      if (parsed.depth > this.maxDepthSeen) this.maxDepthSeen = parsed.depth;
      if (parsed.seldepth > this.maxSelDepthSeen) this.maxSelDepthSeen = parsed.seldepth;
      if (parsed.nodes > 0) this.lastNodes = parsed.nodes;
      if (parsed.nps > 0) this.lastNps = parsed.nps;

      this.scheduleSearchFlush();
    }
  }

  private sendOptionIfSupported(name: string, value: string | number | boolean): void {
    const lower = name.toLowerCase();
    if (this.supportedOptions.size > 0 && !this.supportedOptions.has(lower)) {
      return;
    }
    this.worker?.postMessage(`setoption name ${name} value ${value}`);
  }

  private launchJob(job: WorkerSearchRequest): void {
    if (!this.worker) return;
    this.clearFlushTimer();
    this.lastActivityAt = Date.now();

    // Reuse cached full-strength analysis when revisiting the exact position with >= target depth
    if (
      job.allowCacheSeed &&
      !job.infinite &&
      !job.limitStrength &&
      (job.skillLevel ?? 20) >= 20 &&
      !job.movetimeMs
    ) {
      const cached = getCachedEval(job.fen, job.depth, Math.min(job.multiPv, 3));
      if (cached && cached.lines.length >= Math.min(job.multiPv, 3)) {
        const sliced = cached.lines.slice(0, job.multiPv);
        this.isSearching = false;
        this.activeJob = null;
        this.onStatusCallback?.('completed');
        job.onUpdate(
          sliced,
          cached.depth,
          cached.seldepth,
          cached.nodes,
          0,
          cached.elapsedMs,
          'completed',
          job.fen
        );
        if (cached.bestMoveUci) {
          job.onBestMove?.(cached.bestMoveUci, job.fen);
        }
        return;
      }
    }

    const searchId = ++this.searchSeq;
    this.activeJob = { ...job, searchId, startedAt: Date.now() };
    this.rawLinesMap.clear();
    this.parsedLinesCache.clear();
    this.lastFlushAt = 0;
    this.maxDepthSeen = 0;
    this.maxSelDepthSeen = 0;
    this.lastNodes = 0;
    this.lastNps = 0;

    if (this.lastHash !== job.hashMb) {
      this.sendOptionIfSupported('Hash', job.hashMb);
      this.lastHash = job.hashMb;
    }
    if (this.lastMultiPv !== job.multiPv) {
      this.sendOptionIfSupported('MultiPV', job.multiPv);
      this.lastMultiPv = job.multiPv;
    }
    if (this.lastWdl !== job.showWdl) {
      this.sendOptionIfSupported('UCI_ShowWDL', job.showWdl ? 'true' : 'false');
      this.lastWdl = job.showWdl;
    }

    const limitStr = !!job.limitStrength;
    if (this.lastLimitStrength !== limitStr) {
      this.sendOptionIfSupported('UCI_LimitStrength', limitStr ? 'true' : 'false');
      this.lastLimitStrength = limitStr;
    }

    if (limitStr && job.elo !== undefined) {
      const clampedElo = Math.max(1320, Math.min(3190, Math.round(job.elo)));
      if (this.lastElo !== clampedElo) {
        this.sendOptionIfSupported('UCI_Elo', clampedElo);
        this.lastElo = clampedElo;
      }
    }

    const targetSkill = job.skillLevel !== undefined ? Math.max(0, Math.min(20, Math.round(job.skillLevel))) : 20;
    if (this.lastSkill !== targetSkill) {
      this.sendOptionIfSupported('Skill Level', targetSkill);
      this.lastSkill = targetSkill;
    }

    this.isSearching = true;
    this.onStatusCallback?.('searching');
    this.worker.postMessage(`position fen ${job.fen}`);

    // Support true depth 1..30 (never silently lower!)
    const clampedDepth = Math.max(1, Math.min(30, Math.round(job.depth)));
    if (job.infinite) {
      this.lastSentCommand = 'go infinite';
    } else if (job.movetimeMs && job.movetimeMs > 0) {
      this.lastSentCommand = `go movetime ${Math.round(job.movetimeMs)}`;
    } else {
      this.lastSentCommand = `go depth ${clampedDepth}`;
    }
    this.worker.postMessage(this.lastSentCommand);
  }

  public analyze(job: WorkerSearchRequest): void {
    this.lastActivityAt = Date.now();
    if (!this.worker) {
      this.pendingJob = job;
      this.initWorker();
      return;
    }

    // Avoid killing & restarting Stockfish if already searching the exact same request
    if (
      this.isSearching &&
      this.activeJob &&
      !this.pendingJob &&
      !this.waitingForStopBestMove &&
      this.activeJob.fen === job.fen &&
      this.activeJob.depth === job.depth &&
      this.activeJob.multiPv === job.multiPv &&
      this.activeJob.hashMb === job.hashMb &&
      Boolean(this.activeJob.infinite) === Boolean(job.infinite) &&
      (this.activeJob.movetimeMs ?? 0) === (job.movetimeMs ?? 0) &&
      Boolean(this.activeJob.limitStrength) === Boolean(job.limitStrength) &&
      (this.activeJob.elo ?? 0) === (job.elo ?? 0) &&
      (this.activeJob.skillLevel ?? 20) === (job.skillLevel ?? 20)
    ) {
      this.activeJob = {
        ...this.activeJob,
        throttleMs: job.throttleMs,
        onUpdate: job.onUpdate,
        onBestMove: job.onBestMove,
        onError: job.onError,
      };
      return;
    }

    if (this.isSearching || this.waitingForStopBestMove) {
      // Strictly serialize: stop old search, clear activeJob so stale info is dropped, await bestmove + isready
      this.clearFlushTimer();
      this.activeJob = null;
      this.pendingJob = job;
      if (!this.waitingForStopBestMove) {
        this.waitingForStopBestMove = true;
        this.worker.postMessage('stop');
      }
      return;
    }

    if (this.isReady && !this.waitingForReadyOk) {
      this.launchJob(job);
    } else {
      this.pendingJob = job;
      if (!this.waitingForReadyOk) {
        this.waitingForReadyOk = true;
        this.worker.postMessage('isready');
      }
    }
  }

  /**
   * Evaluates a single FEN cleanly using real Stockfish WASM + LRU cache + MultiPV + stability tracking.
   */
  public evaluateOnce(
    fen: string,
    opts: { depth?: number; movetimeMs?: number; multiPv?: number; hashMb?: number; throttleMs?: number; skipCache?: boolean } = {}
  ): Promise<SingleEvalResult | null> {
    const reqDepth = Math.max(1, Math.min(30, Math.round(opts.depth ?? 12)));
    const reqMultiPv = opts.multiPv ?? 2;
    const reqHash = opts.hashMb ?? 32;

    if (!opts.skipCache) {
      const cached = getCachedEval(fen, reqDepth, reqMultiPv, reqHash);
      if (cached) return Promise.resolve(cached);
    }

    return new Promise((resolve) => {
      let settled = false;
      let latestLines: EngineLine[] = [];
      let latestDepth = 0;
      let latestSelDepth = 0;
      let latestNodes = 0;
      let latestElapsed = 0;
      const topScoreHistory: { depth: number; score: number }[] = [];

      const finish = (bestMoveUci?: string, timedOut = false) => {
        if (settled) return;
        settled = true;
        window.clearTimeout(safetyTimer);
        if (latestLines.length === 0 && !bestMoveUci) {
          resolve(null);
          return;
        }
        const sorted = [...latestLines].sort((a, b) => a.multipv - b.multipv);
        const top = sorted[0];
        const second = sorted[1];

        let isUnstable = false;
        if (topScoreHistory.length >= 2) {
          const last = topScoreHistory[topScoreHistory.length - 1].score;
          const prev = topScoreHistory[topScoreHistory.length - 2].score;
          if (Math.abs(last - prev) >= 120) isUnstable = true;
        }

        const depthReached = latestDepth || top?.depth || 0;
        const confidence: 'high' | 'medium' | 'low' =
          depthReached >= 13 && !isUnstable ? 'high' : depthReached >= 8 ? 'medium' : 'low';

        const result: SingleEvalResult = {
          fen,
          scoreType: top?.scoreType ?? 'cp',
          scoreWhite: top?.scoreWhite ?? 0,
          bestMoveUci: top?.bestMoveUci ?? bestMoveUci ?? '',
          bestMoveSan: top?.bestMoveSan ?? '',
          secondBestScoreType: second?.scoreType,
          secondBestScoreWhite: second?.scoreWhite,
          secondBestMoveSan: second?.bestMoveSan,
          depth: depthReached,
          seldepth: latestSelDepth || top?.seldepth || depthReached,
          nodes: latestNodes || top?.nodes || 0,
          elapsedMs: latestElapsed,
          confidence,
          isUnstable,
          timedOut,
          pvSan: top?.pvMoves.map((p) => p.san) ?? [],
          pvUci: top?.pvUci ?? [],
          lines: sorted,
        };
        if (!timedOut) {
          cacheEvalResult(result, reqMultiPv, reqHash);
        }
        resolve(result);
      };

      const timeoutMs = opts.movetimeMs
        ? opts.movetimeMs + 10000
        : reqDepth >= 22
          ? 60000
          : reqDepth >= 16
            ? 30000
            : 18000;

      const safetyTimer = window.setTimeout(() => {
        this.stop();
        finish(undefined, true);
      }, timeoutMs);

      this.analyze({
        fen,
        depth: reqDepth,
        movetimeMs: opts.movetimeMs,
        multiPv: reqMultiPv,
        hashMb: reqHash,
        showWdl: false,
        limitStrength: false,
        skillLevel: 20,
        throttleMs: opts.throttleMs,
        onUpdate: (lines, depth, seldepth, nodes, _nps, elapsedMs, status) => {
          if (lines.length > 0) {
            latestLines = lines;
            const t = lines.find((l) => l.multipv === 1);
            if (t && t.scoreType === 'cp') {
              const lastEntry = topScoreHistory[topScoreHistory.length - 1];
              if (!lastEntry || lastEntry.depth !== t.depth) {
                topScoreHistory.push({ depth: t.depth, score: t.scoreWhite });
              }
            }
          }
          if (depth > latestDepth) latestDepth = depth;
          if (seldepth > latestSelDepth) latestSelDepth = seldepth;
          if (nodes > latestNodes) latestNodes = nodes;
          latestElapsed = elapsedMs;
          if (status === 'completed' || status === 'interrupted') {
            finish(undefined, false);
          }
        },
        onBestMove: (uci) => finish(uci, false),
        onError: () => {
          settled = true;
          window.clearTimeout(safetyTimer);
          resolve(null);
        },
      });
    });
  }

  public stop(): void {
    this.clearFlushTimer();
    this.pendingJob = null;
    this.activeJob = null;
    if (this.worker && this.isSearching) {
      this.waitingForStopBestMove = true;
      this.worker.postMessage('stop');
      this.isSearching = false;
      this.lastActivityAt = Date.now();
      this.onStatusCallback?.('interrupted');
    }
  }

  public getEngineName(): string {
    return this.engineName;
  }

  public terminate(): void {
    this.clearFlushTimer();
    this.pendingJob = null;
    this.activeJob = null;
    this.worker?.terminate();
    this.worker = null;
    this.isReady = false;
    this.isSearching = false;
    this.waitingForStopBestMove = false;
  }
}

/**
 * Calibrated ELO -> Stockfish configuration covering 800 to 3200.
 * Every band differs meaningfully across depth, search time, MultiPV candidate count,
 * opening book cutoff, endgame depth, positional accuracy, and mistake tendency.
 */
export function eloToStockfishConfig(elo: number): StockfishEloConfig {
  const clamped = Math.max(800, Math.min(3200, Math.round(elo)));
  const norm = (clamped - 800) / (3200 - 800); // 0..1

  if (clamped >= 3100) {
    return {
      limitStrength: false,
      uciElo: 3190,
      skillLevel: 20,
      suggestedDepth: clamped >= 3200 ? 20 : 18,
      moveTimeMs: clamped >= 3200 ? 4500 : 3200,
      multiPv: 3,
      cpTolerance: 18,
      bookMaxPly: 18,
      mistakeWeight: 0,
      endgameDepthBonus: 4,
      positionalAccuracy: 1,
    };
  }

  if (clamped < 1320) {
    const t = (clamped - 800) / (1320 - 800);
    return {
      limitStrength: false,
      uciElo: 1320,
      skillLevel: Math.max(0, Math.round(t * 4)),
      suggestedDepth: Math.max(1, Math.round(1 + t * 3)),
      moveTimeMs: Math.round(250 + t * 350),
      multiPv: 4,
      cpTolerance: Math.round(220 - t * 85),
      bookMaxPly: clamped >= 1150 ? 4 : 0,
      mistakeWeight: +(0.48 - t * 0.16).toFixed(2),
      endgameDepthBonus: 0,
      positionalAccuracy: +(0.32 + t * 0.2).toFixed(2),
    };
  }

  const t = (clamped - 1320) / (3100 - 1320); // 0..1
  const skill = Math.round(4 + t * 16);
  const depth = Math.round(5 + t * 13);
  const moveTimeMs = Math.round(650 + Math.pow(t, 1.35) * 2400);
  const cpTolerance = Math.round(135 - Math.pow(t, 0.85) * 112); // 135cp at 1320 -> 23cp at 3100
  const bookMaxPly = clamped >= 2600 ? 16 : clamped >= 2200 ? 12 : clamped >= 1800 ? 9 : 6;
  const mistakeWeight = +(Math.max(0, 0.3 - t * 0.3)).toFixed(2);
  const endgameDepthBonus = clamped >= 2400 ? 3 : clamped >= 1800 ? 2 : 1;

  return {
    limitStrength: true,
    uciElo: clamped,
    skillLevel: Math.max(4, Math.min(20, skill)),
    suggestedDepth: Math.max(1, Math.min(30, depth)),
    moveTimeMs,
    multiPv: clamped >= 2800 ? 3 : 4,
    cpTolerance: Math.max(18, cpTolerance),
    bookMaxPly,
    mistakeWeight,
    endgameDepthBonus,
    positionalAccuracy: +(0.52 + norm * 0.48).toFixed(2),
  };
}
