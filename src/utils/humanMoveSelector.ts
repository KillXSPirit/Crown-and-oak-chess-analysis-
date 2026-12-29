import { Chess, type Square } from 'chess.js';
import type { EngineLine, PieceColor, PieceType } from '../types/chess';
import { OPENINGS_CATALOG } from '../data/openings';

export type HumanLevelId = 'casual' | 'club' | 'master' | 'gm';

export interface HumanLevelMeta {
  id: HumanLevelId;
  label: string;
  approxElo: number;
  cpTolerance: number;
  description: string;
}

export const HUMAN_LEVELS: HumanLevelMeta[] = [
  {
    id: 'casual',
    label: 'Casual',
    approxElo: 1100,
    cpTolerance: 140,
    description: 'Plays obvious developing moves, recaptures, and simple threats.',
  },
  {
    id: 'club',
    label: 'Club',
    approxElo: 1600,
    cpTolerance: 75,
    description: 'Solid theory, natural development, and practical attacking choices.',
  },
  {
    id: 'master',
    label: 'Master',
    approxElo: 2200,
    cpTolerance: 42,
    description: 'Strong positional intuition with minimal computer-only weirdness.',
  },
  {
    id: 'gm',
    label: 'Practical GM',
    approxElo: 2600,
    cpTolerance: 24,
    description: 'Top-tier human choices balancing objectivity with practical ease.',
  },
];

export interface HumanMoveChoice {
  uci: string;
  san: string;
  source: 'book' | 'engine_human';
  cpFromBest: number;
  reasoning: string;
  humanScore: number;
}

const CENTER_SQUARES = new Set(['d4', 'd5', 'e4', 'e5']);
const EXTENDED_CENTER = new Set(['c3', 'c4', 'c5', 'c6', 'd3', 'd6', 'e3', 'e6', 'f3', 'f4', 'f5', 'f6']);

function isBackRank(sq: string, color: PieceColor): boolean {
  return color === 'w' ? sq[1] === '1' : sq[1] === '8';
}

let BOOK_INDEX_BY_FEN: Map<string, Map<string, number>> | null = null;

function ensureBookIndex(): Map<string, Map<string, number>> {
  if (BOOK_INDEX_BY_FEN) return BOOK_INDEX_BY_FEN;
  const index = new Map<string, Map<string, number>>();
  for (const op of OPENINGS_CATALOG) {
    try {
      const ch = new Chess();
      for (let i = 0; i < op.moves.length; i++) {
        const boardKey = ch.fen().split(' ').slice(0, 4).join(' ');
        const nextSan = op.moves[i];
        let map = index.get(boardKey);
        if (!map) {
          map = new Map<string, number>();
          index.set(boardKey, map);
        }
        map.set(nextSan, (map.get(nextSan) ?? 0) + 1);
        if (!ch.move(nextSan)) break;
      }
    } catch {
      // skip invalid opening line
    }
  }
  BOOK_INDEX_BY_FEN = index;
  return index;
}

function getBookContinuations(sanHistory: string[], currentFen: string): Map<string, number> {
  const counts = new Map<string, number>();
  const ply = sanHistory.length;

  for (const op of OPENINGS_CATALOG) {
    if (op.moves.length <= ply) continue;
    let matchesPrefix = true;
    for (let i = 0; i < ply; i++) {
      if (op.moves[i] !== sanHistory[i]) {
        matchesPrefix = false;
        break;
      }
    }
    if (matchesPrefix) {
      const nextSan = op.moves[ply];
      counts.set(nextSan, (counts.get(nextSan) ?? 0) + 1);
    }
  }

  if (counts.size === 0 && ply <= 10) {
    const fenBoard = currentFen.split(' ').slice(0, 4).join(' ');
    const indexed = ensureBookIndex().get(fenBoard);
    if (indexed) {
      for (const [san, cnt] of indexed.entries()) {
        counts.set(san, cnt);
      }
    }
  }
  return counts;
}

/**
 * Selects a realistic, practical HUMAN move using:
 * 1) Real Opening Database mainline frequencies (when in theory and safe)
 * 2) Real Stockfish MultiPV candidates scored by concrete chess human-likeness heuristics
 */
export function selectHumanMove(params: {
  fen: string;
  sanHistory: string[];
  candidates: EngineLine[];
  level: HumanLevelId;
  preferVariety?: boolean;
}): HumanMoveChoice | null {
  const { fen, sanHistory, candidates, level, preferVariety = false } = params;
  const meta = HUMAN_LEVELS.find((l) => l.id === level) ?? HUMAN_LEVELS[1];

  let chess: Chess;
  try {
    chess = new Chess(fen);
  } catch {
    return null;
  }

  const sideToMove: PieceColor = chess.turn();
  const ply = sanHistory.length;
  const isOpening = ply <= 16;

  // 1) Check real opening book continuations (counts how many DB variations play each move)
  const bookCounts = isOpening ? getBookContinuations(sanHistory, fen) : new Map<string, number>();

  // Filter valid candidate lines from Stockfish first
  const sorted = [...candidates].sort((a, b) => a.multipv - b.multipv);

  // If we have book moves AND no engine lines yet, pick the most frequent legal book move
  if (sorted.length === 0 && bookCounts.size > 0) {
    const rankedBook = Array.from(bookCounts.entries()).sort((a, b) => b[1] - a[1]);
    for (const [san, count] of rankedBook) {
      const m = chess.move(san);
      if (m) {
        chess.undo();
        return {
          uci: `${m.from}${m.to}${m.promotion ?? ''}`,
          san: m.san,
          source: 'book',
          cpFromBest: 0,
          reasoning: `Established opening move (${count} line${count === 1 ? '' : 's'} in book)`,
          humanScore: 100 + count * 10,
        };
      }
    }
  }

  if (sorted.length === 0) {
    const legalMoves = chess.moves({ verbose: true });
    if (legalMoves.length === 0) return null;

    let bestMove = legalMoves[0];
    let bestHeuristic = -999;
    let bestReason = 'Natural practical move';

    const pieceValues: Record<string, number> = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 0 };
    const oppCol: PieceColor = sideToMove === 'w' ? 'b' : 'w';

    for (const m of legalMoves) {
      let score = 50;
      let reason = 'Practical development';

      if (m.san.includes('#')) {
        return {
          uci: `${m.from}${m.to}${m.promotion ?? ''}`,
          san: m.san,
          source: 'engine_human',
          cpFromBest: 0,
          reasoning: 'Delivering checkmate',
          humanScore: 999,
        };
      }

      if (m.isKingsideCastle() || m.isQueensideCastle()) {
        score += 36;
        reason = 'Castles for king safety';
      } else if (isOpening && (m.piece === 'n' || m.piece === 'b') && isBackRank(m.from, sideToMove)) {
        score += 24;
        reason = 'Natural minor piece development';
      } else if (CENTER_SQUARES.has(m.to)) {
        score += m.piece === 'p' ? 18 : 14;
        reason = 'Controls the center';
      } else if (EXTENDED_CENTER.has(m.to) && (m.piece === 'n' || m.piece === 'b')) {
        score += 10;
        reason = 'Active piece placement';
      }

      chess.move(m);
      const attackedAfter = chess.isAttacked(m.to, oppCol);
      chess.undo();

      if (m.captured) {
        const gained = pieceValues[m.captured] ?? 1;
        const risked = pieceValues[m.piece] ?? 1;
        score += attackedAfter ? (gained - risked) * 14 + 8 : gained * 12 + 12;
        reason = attackedAfter ? 'Calculated capture' : 'Wins material';
      } else if (attackedAfter && (pieceValues[m.piece] ?? 0) > 1) {
        score -= (pieceValues[m.piece] ?? 3) * 8;
      }

      if (m.san.includes('+')) {
        score += 9;
        if (!m.captured) reason = 'Forcing check';
      }

      if (isOpening && m.piece === 'p' && (m.from[0] === 'a' || m.from[0] === 'h') && !m.captured) {
        score -= 18;
      }
      if (ply <= 10 && m.piece === 'q' && !m.captured && !m.san.includes('+')) {
        score -= 15;
      }

      if (preferVariety) {
        score += (Math.random() - 0.5) * (level === 'casual' ? 22 : level === 'club' ? 10 : 4);
      }

      if (score > bestHeuristic) {
        bestHeuristic = score;
        bestMove = m;
        bestReason = reason;
      }
    }

    return {
      uci: `${bestMove.from}${bestMove.to}${bestMove.promotion ?? ''}`,
      san: bestMove.san,
      source: 'engine_human',
      cpFromBest: 0,
      reasoning: bestReason,
      humanScore: bestHeuristic,
    };
  }

  const top = sorted[0];
  // Never deviate from a forced checkmate!
  if (top.scoreType === 'mate') {
    const mateForMover = sideToMove === 'w' ? top.scoreWhite : -top.scoreWhite;
    if (mateForMover > 0) {
      return {
        uci: top.bestMoveUci,
        san: top.bestMoveSan,
        source: 'engine_human',
        cpFromBest: 0,
        reasoning: 'Forced checkmate sequence',
        humanScore: 999,
      };
    }
  }

  const topScoreMover = sideToMove === 'w' ? top.scoreWhite : -top.scoreWhite;
  const oppColor: PieceColor = sideToMove === 'w' ? 'b' : 'w';
  const kingStartSq = sideToMove === 'w' ? 'e1' : 'e8';
  const kingUncastled = chess.get(kingStartSq as Square)?.type === 'k';

  const scored: HumanMoveChoice[] = [];

  for (const line of sorted) {
    if (line.scoreType === 'mate') continue;
    const scoreMover = sideToMove === 'w' ? line.scoreWhite : -line.scoreWhite;
    const cpFromBest = Math.max(0, Math.round(topScoreMover - scoreMover));
    if (cpFromBest > meta.cpTolerance) continue;

    let move;
    try {
      const from = line.bestMoveUci.slice(0, 2);
      const to = line.bestMoveUci.slice(2, 4);
      const promotion = line.bestMoveUci.length > 4 ? (line.bestMoveUci[4] as PieceType) : undefined;
      move = chess.move({ from, to, promotion });
      if (!move) continue;
    } catch {
      continue;
    }

    const attackedOnTarget = chess.isAttacked(move.to, oppColor);
    chess.undo();

    let humanScore = 100 - cpFromBest * 0.45;
    const reasons: string[] = [];

    const bookHits = bookCounts.get(move.san) ?? 0;
    if (bookHits > 0) {
      humanScore += Math.min(48, 18 + bookHits * 8);
      reasons.push(`in ${bookHits} book line${bookHits === 1 ? '' : 's'}`);
    }

    if (move.isKingsideCastle() || move.isQueensideCastle()) {
      humanScore += 32;
      if (kingUncastled) humanScore += 12;
      reasons.push('castles for king safety');
    }

    if (isOpening && (move.piece === 'n' || move.piece === 'b') && isBackRank(move.from, sideToMove)) {
      humanScore += 22;
      reasons.push('natural development');
    }

    if (CENTER_SQUARES.has(move.to)) {
      humanScore += move.piece === 'p' ? 16 : 12;
      if (reasons.length === 0) reasons.push('fights for the center');
    } else if (EXTENDED_CENTER.has(move.to) && (move.piece === 'n' || move.piece === 'b')) {
      humanScore += 8;
    }

    if (
      isOpening &&
      move.piece === 'p' &&
      (move.from[0] === 'a' || move.from[0] === 'h') &&
      bookHits === 0 &&
      !move.captured
    ) {
      humanScore -= 24;
    }

    if (ply <= 10 && move.piece === 'q' && !move.captured && !move.san.includes('+') && bookHits === 0) {
      humanScore -= 18;
    }

    if (move.captured) {
      humanScore += 10;
      if (reasons.length === 0) reasons.push('practical capture');
    }
    if (move.san.includes('+')) {
      humanScore += 9;
      if (reasons.length === 0) reasons.push('forcing check');
    }
    if (!attackedOnTarget && (move.piece === 'n' || move.piece === 'b')) {
      humanScore += 5;
    }

    if (preferVariety && scored.length < 3) {
      humanScore += (Math.random() - 0.5) * (level === 'casual' ? 28 : level === 'club' ? 14 : 6);
    }

    const reasonText =
      reasons.length > 0
        ? `${reasons[0].charAt(0).toUpperCase()}${reasons[0].slice(1)}${
            cpFromBest > 0 ? ` (${(cpFromBest / 100).toFixed(2)} below #1)` : ''
          }`
        : cpFromBest === 0
          ? 'Strongest natural move'
          : `Practical alternative (${(cpFromBest / 100).toFixed(2)} below #1)`;

    scored.push({
      uci: line.bestMoveUci,
      san: move.san,
      source: bookHits > 0 ? 'book' : 'engine_human',
      cpFromBest,
      reasoning: reasonText,
      humanScore,
    });
  }

  if (scored.length === 0) {
    return {
      uci: top.bestMoveUci,
      san: top.bestMoveSan,
      source: 'engine_human',
      cpFromBest: 0,
      reasoning: 'Best available move',
      humanScore: 100,
    };
  }

  scored.sort((a, b) => b.humanScore - a.humanScore);
  return scored[0];
}

/**
 * Transforms Stockfish MultiPV lines + Opening Book frequencies into full Human Engine variations (#1, #2, #3),
 * updating arrows, variation lists, and likelihood percentages to match realistic human choices for the chosen level.
 */
export function rankHumanEngineLines(params: {
  fen: string;
  sanHistory: string[];
  candidates: EngineLine[];
  level: HumanLevelId;
}): EngineLine[] {
  const { fen, sanHistory, candidates, level } = params;
  const meta = HUMAN_LEVELS.find((l) => l.id === level) ?? HUMAN_LEVELS[1];

  let chess: Chess;
  try {
    chess = new Chess(fen);
  } catch {
    return candidates;
  }

  const sideToMove: PieceColor = chess.turn();
  const ply = sanHistory.length;
  const isOpening = ply <= 16;
  const bookCounts = isOpening ? getBookContinuations(sanHistory, fen) : new Map<string, number>();
  const sorted = [...candidates].sort((a, b) => a.multipv - b.multipv);

  if (sorted.length === 0) {
    // Provide book-backed human lines immediately if Stockfish hasn't returned depth 1 yet
    if (bookCounts.size > 0) {
      const topBooks = Array.from(bookCounts.entries())
        .sort((a, b) => b[1] - a[1])
        .slice(0, 3);
      const totalHits = topBooks.reduce((sum, [, c]) => sum + c, 0) || 1;
      const lines: EngineLine[] = [];
      topBooks.forEach(([san, hits], i) => {
        try {
          const mv = chess.move(san);
          if (!mv) return;
          const afterFen = chess.fen();
          chess.undo();
          const uci = `${mv.from}${mv.to}${mv.promotion ?? ''}`;
          lines.push({
            multipv: i + 1,
            depth: 0,
            seldepth: 0,
            scoreType: 'cp',
            scoreWhite: sideToMove === 'w' ? 20 : -20,
            scoreSide: 20,
            nodes: 0,
            nps: 0,
            pvUci: [uci],
            pvMoves: [{ uci, san: mv.san, fenAfter: afterFen }],
            bestMoveUci: uci,
            bestMoveSan: mv.san,
            humanNote: `Book theory (${hits} line${hits === 1 ? '' : 's'})`,
            humanLikelihood: Math.max(15, Math.round((hits / totalHits) * 100)),
          });
        } catch {
          // ignore
        }
      });
      return lines;
    }
    return [];
  }

  const top = sorted[0];
  const topScoreMover = sideToMove === 'w' ? top.scoreWhite : -top.scoreWhite;
  const kingStartSq = sideToMove === 'w' ? 'e1' : 'e8';
  const kingUncastled = chess.get(kingStartSq as Square)?.type === 'k';

  const scoredLines: Array<{ line: EngineLine; humanScore: number; note: string }> = [];

  for (const line of sorted) {
    const scoreMover = sideToMove === 'w' ? line.scoreWhite : -line.scoreWhite;
    const isMateForMover = line.scoreType === 'mate' && scoreMover > 0;
    const cpFromBest = isMateForMover ? 0 : Math.max(0, Math.round(topScoreMover - scoreMover));

    let humanScore = isMateForMover ? 999 : 100 - cpFromBest * 0.42;
    if (!isMateForMover && cpFromBest > meta.cpTolerance) {
      humanScore -= (cpFromBest - meta.cpTolerance) * 0.7;
    }

    const reasons: string[] = [];
    try {
      const from = line.bestMoveUci.slice(0, 2);
      const to = line.bestMoveUci.slice(2, 4);
      const promotion = line.bestMoveUci.length > 4 ? (line.bestMoveUci[4] as PieceType) : undefined;
      const move = chess.move({ from, to, promotion });
      if (move) {
        chess.undo();
        const bookHits = bookCounts.get(move.san) ?? 0;
        if (bookHits > 0) {
          humanScore += Math.min(48, 18 + bookHits * 8);
          reasons.push(`In ${bookHits} book line${bookHits === 1 ? '' : 's'}`);
        }
        if (move.isKingsideCastle() || move.isQueensideCastle()) {
          humanScore += kingUncastled ? 42 : 32;
          reasons.push('Castles for king safety');
        }
        if (isOpening && (move.piece === 'n' || move.piece === 'b') && isBackRank(move.from, sideToMove)) {
          humanScore += 22;
          if (reasons.length === 0) reasons.push('Natural development');
        }
        if (CENTER_SQUARES.has(move.to)) {
          humanScore += move.piece === 'p' ? 16 : 12;
          if (reasons.length === 0) reasons.push('Fights for the center');
        } else if (EXTENDED_CENTER.has(move.to) && (move.piece === 'n' || move.piece === 'b')) {
          humanScore += 8;
        }
        if (
          isOpening &&
          move.piece === 'p' &&
          (move.from[0] === 'a' || move.from[0] === 'h') &&
          bookHits === 0 &&
          !move.captured
        ) {
          humanScore -= 24;
        }
        if (ply <= 10 && move.piece === 'q' && !move.captured && !move.san.includes('+') && bookHits === 0) {
          humanScore -= 18;
        }
        if (move.captured) {
          humanScore += 10;
          if (reasons.length === 0) reasons.push('Practical capture');
        }
        if (move.san.includes('+')) {
          humanScore += 9;
          if (reasons.length === 0) reasons.push('Forcing check');
        }
      }
    } catch {
      // ignore invalid parse
    }

    const note = isMateForMover
      ? 'Forced mate'
      : reasons[0] ?? (cpFromBest <= 12 ? 'Strong human move' : 'Natural human option');

    scoredLines.push({ line, humanScore, note });
  }

  scoredLines.sort((a, b) => b.humanScore - a.humanScore);

  const top3 = scoredLines.slice(0, 3);
  const minScore = Math.min(...top3.map((s) => s.humanScore));
  const weights = top3.map((s) => Math.max(4, s.humanScore - minScore + 18));
  const totalWeight = weights.reduce((acc, w) => acc + w, 0) || 1;

  return top3.map((entry, idx) => ({
    ...entry.line,
    multipv: idx + 1,
    humanNote: entry.note,
    humanLikelihood: Math.max(8, Math.round((weights[idx] / totalWeight) * 100)),
  }));
}
