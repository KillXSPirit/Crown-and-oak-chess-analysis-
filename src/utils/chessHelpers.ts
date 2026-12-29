import { Chess } from 'chess.js';
import type { MoveRecord, OpponentEvalMode, PieceColor, PieceType } from '../types/chess';

export const START_FEN = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';

export const PIECE_VALUES: Record<PieceType, number> = {
  p: 1,
  n: 3,
  b: 3,
  r: 5,
  q: 9,
  k: 0,
};

export const PIECE_VALUES_CP: Record<PieceType, number> = {
  p: 100,
  n: 320,
  b: 330,
  r: 500,
  q: 900,
  k: 0,
};

export interface MaterialSummary {
  capturedByWhite: PieceType[];
  capturedByBlack: PieceType[];
  whiteAdvantage: number; // positive = white up, negative = black up
}

const STARTING_COUNTS: Record<PieceColor, Record<Exclude<PieceType, 'k'>, number>> = {
  w: { q: 1, r: 2, b: 2, n: 2, p: 8 },
  b: { q: 1, r: 2, b: 2, n: 2, p: 8 },
};

export function computeMaterialSummary(fen: string): MaterialSummary {
  const chess = new Chess();
  try {
    chess.load(fen, { skipValidation: true });
  } catch {
    return { capturedByWhite: [], capturedByBlack: [], whiteAdvantage: 0 };
  }

  const current: Record<PieceColor, Record<Exclude<PieceType, 'k'>, number>> = {
    w: { q: 0, r: 0, b: 0, n: 0, p: 0 },
    b: { q: 0, r: 0, b: 0, n: 0, p: 0 },
  };

  let whiteMat = 0;
  let blackMat = 0;

  for (const row of chess.board()) {
    for (const sq of row) {
      if (!sq || sq.type === 'k') continue;
      current[sq.color][sq.type] += 1;
      const val = PIECE_VALUES[sq.type];
      if (sq.color === 'w') whiteMat += val;
      else blackMat += val;
    }
  }

  const order: Exclude<PieceType, 'k'>[] = ['q', 'r', 'b', 'n', 'p'];
  const capturedByWhite: PieceType[] = [];
  const capturedByBlack: PieceType[] = [];

  for (const p of order) {
    const blackMissing = Math.max(0, STARTING_COUNTS.b[p] - current.b[p]);
    for (let i = 0; i < blackMissing; i++) capturedByWhite.push(p);

    const whiteMissing = Math.max(0, STARTING_COUNTS.w[p] - current.w[p]);
    for (let i = 0; i < whiteMissing; i++) capturedByBlack.push(p);
  }

  return {
    capturedByWhite,
    capturedByBlack,
    whiteAdvantage: whiteMat - blackMat,
  };
}

export function detectGamePhase(fen: string, ply: number): 'opening' | 'middlegame' | 'endgame' {
  const chess = new Chess();
  try {
    chess.load(fen, { skipValidation: true });
  } catch {
    return ply <= 16 ? 'opening' : 'middlegame';
  }

  let nonPawnMaterial = 0;
  let queens = 0;
  for (const row of chess.board()) {
    for (const cell of row) {
      if (!cell || cell.type === 'p' || cell.type === 'k') continue;
      nonPawnMaterial += PIECE_VALUES[cell.type];
      if (cell.type === 'q') queens += 1;
    }
  }

  if (nonPawnMaterial <= 22 || (queens === 0 && nonPawnMaterial <= 26)) {
    return 'endgame';
  }
  if (ply <= 18 && nonPawnMaterial >= 52) {
    return 'opening';
  }
  return 'middlegame';
}

/** Standard Scharnagl Chess960 starting FEN generator */
export function generateChess960Fen(): string {
  const rank: (string | null)[] = Array(8).fill(null);
  const pick = <T,>(arr: T[]): T => arr[Math.floor(Math.random() * arr.length)];

  // Bishops on opposite colors
  const lightSq = [1, 3, 5, 7];
  const darkSq = [0, 2, 4, 6];
  rank[pick(lightSq)] = 'B';
  rank[pick(darkSq)] = 'B';

  // Queen
  const emptyAfterB = rank.map((v, i) => (v === null ? i : -1)).filter((i) => i >= 0);
  rank[pick(emptyAfterB)] = 'Q';

  // Two Knights
  for (let n = 0; n < 2; n++) {
    const empty = rank.map((v, i) => (v === null ? i : -1)).filter((i) => i >= 0);
    rank[pick(empty)] = 'N';
  }

  // Remaining 3 empty squares become R - K - R in order
  const rem = rank.map((v, i) => (v === null ? i : -1)).filter((i) => i >= 0);
  rank[rem[0]] = 'R';
  rank[rem[1]] = 'K';
  rank[rem[2]] = 'R';

  const whiteRow = rank.join('');
  const blackRow = whiteRow.toLowerCase();
  return `${blackRow}/pppppppp/8/8/8/8/PPPPPPPP/${whiteRow} w KQkq - 0 1`;
}

export function buildOpponentFen(
  currentFen: string,
  mode: OpponentEvalMode,
  topMoveUci?: string
): { fen: string | null; reason?: string } {
  if (mode === 'responses') {
    if (!topMoveUci) {
      return { fen: null, reason: 'Waiting for top engine move…' };
    }
    try {
      const chess = new Chess(currentFen);
      const from = topMoveUci.slice(0, 2);
      const to = topMoveUci.slice(2, 4);
      const promotion = topMoveUci.length > 4 ? (topMoveUci[4] as PieceType) : undefined;
      const moved = chess.move({ from, to, promotion });
      if (!moved) {
        return { fen: null, reason: 'No legal reply position.' };
      }
      if (chess.isGameOver()) {
        return {
          fen: null,
          reason: chess.isCheckmate() ? 'Position is checkmate after best move.' : 'Game ends after best move.',
        };
      }
      return { fen: chess.fen() };
    } catch {
      return { fen: null, reason: 'Could not construct reply position.' };
    }
  }

  try {
    const parts = currentFen.split(' ');
    if (parts.length < 4) return { fen: null, reason: 'Invalid FEN.' };
    const currentTurn = parts[1] as PieceColor;
    const otherTurn: PieceColor = currentTurn === 'w' ? 'b' : 'w';
    parts[1] = otherTurn;
    parts[3] = '-';
    const flippedFen = parts.join(' ');
    const chess = new Chess();
    chess.load(flippedFen, { skipValidation: true });

    const currentKings = chess.findPiece({ type: 'k', color: currentTurn });
    const otherKings = chess.findPiece({ type: 'k', color: otherTurn });
    if (currentKings.length !== 1 || otherKings.length !== 1) {
      return { fen: null, reason: 'Both kings required for analysis.' };
    }
    if (chess.isAttacked(currentKings[0], otherTurn)) {
      return {
        fen: null,
        reason: `${currentTurn === 'w' ? 'White' : 'Black'} king is currently in check — turn cannot pass.`,
      };
    }
    if (chess.isGameOver()) {
      return { fen: null, reason: 'No legal moves for opponent in this position.' };
    }
    return { fen: chess.fen() };
  } catch {
    return { fen: null, reason: 'Turn-flipped position is not legal.' };
  }
}

export function formatEvalScore(scoreType: 'cp' | 'mate', scoreWhite: number): string {
  if (scoreType === 'mate') {
    const prefix = scoreWhite > 0 ? '+' : '-';
    return `${prefix}M${Math.abs(scoreWhite)}`;
  }
  const pawns = scoreWhite / 100;
  if (Math.abs(pawns) < 0.05) return '0.0';
  return `${pawns > 0 ? '+' : ''}${pawns.toFixed(2)}`;
}

export function evalToWhitePercent(scoreType: 'cp' | 'mate', scoreWhite: number): number {
  if (scoreType === 'mate') {
    return scoreWhite > 0 ? 97 : 3;
  }
  const clamped = Math.max(-1500, Math.min(1500, scoreWhite));
  const winProb = 50 + 50 * (2 / (1 + Math.exp(-0.004 * clamped)) - 1);
  return Math.max(4, Math.min(96, winProb));
}

export function buildMoveHistoryFromSanList(
  sanMoves: string[],
  startFen: string = START_FEN
): MoveRecord[] {
  const chess = new Chess(startFen);
  const records: MoveRecord[] = [];
  for (let i = 0; i < sanMoves.length; i++) {
    const fenBefore = chess.fen();
    const move = chess.move(sanMoves[i]);
    records.push({
      ply: i + 1,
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
    });
  }
  return records;
}

export function buildPgnFromMoves(moves: MoveRecord[], initialFen: string, headers?: Record<string, string>): string {
  const chess = new Chess(initialFen);
  if (initialFen !== START_FEN) {
    chess.setHeader('SetUp', '1');
    chess.setHeader('FEN', initialFen);
  }
  chess.setHeader('Event', headers?.Event ?? 'Crown & Oak Analysis');
  chess.setHeader('Site', headers?.Site ?? 'Crown & Oak Studio');
  chess.setHeader('Date', headers?.Date ?? new Date().toISOString().slice(0, 10).replace(/-/g, '.'));
  if (headers?.White) chess.setHeader('White', headers.White);
  if (headers?.Black) chess.setHeader('Black', headers.Black);
  if (headers?.Result) chess.setHeader('Result', headers.Result);
  if (headers?.ECO) chess.setHeader('ECO', headers.ECO);
  if (headers?.Opening) chess.setHeader('Opening', headers.Opening);

  for (const m of moves) {
    chess.move({ from: m.from, to: m.to, promotion: m.promotion });
  }
  return chess.pgn();
}

export function buildSharePositionUrl(fen: string): string {
  const url = new URL(window.location.href);
  url.searchParams.set('fen', fen);
  return url.toString();
}
