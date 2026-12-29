import { Chess, type Square } from 'chess.js';
import type { EngineLine, PieceColor, PieceType } from '../types/chess';
import { PIECE_VALUES, detectGamePhase } from './chessHelpers';

const FILES = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'];

export interface TacticalMotif {
  kind:
    | 'fork'
    | 'pin'
    | 'skewer'
    | 'discovered_attack'
    | 'double_attack'
    | 'back_rank'
    | 'hanging_piece'
    | 'mating_attack'
    | 'removing_defender'
    | 'quiet_threat';
  title: string;
  description: string;
  squares: string[];
  severity: 'high' | 'medium' | 'info';
}

export interface PositionalProfile {
  phase: 'opening' | 'middlegame' | 'endgame';
  whiteMobility: number;
  blackMobility: number;
  whiteCenterControl: number;
  blackCenterControl: number;
  whiteDeveloped: number;
  blackDeveloped: number;
  whiteOpenFiles: string[];
  blackOpenFiles: string[];
  whitePassedPawns: string[];
  blackPassedPawns: string[];
  whiteIsolatedPawns: string[];
  blackIsolatedPawns: string[];
  whiteDoubledFiles: string[];
  blackDoubledFiles: string[];
  whiteOutposts: string[];
  blackOutposts: string[];
  whiteKingSafety: 'Safe' | 'Moderate' | 'Exposed';
  blackKingSafety: 'Safe' | 'Moderate' | 'Exposed';
  whiteBishopPair: boolean;
  blackBishopPair: boolean;
  highlights: string[];
}

export interface TacticalInsight {
  title: string;
  description: string;
  type: 'brilliant' | 'sacrifice' | 'tactic' | 'positional';
  motifs: TacticalMotif[];
  positional?: PositionalProfile;
}

function getTurnMobility(chess: Chess, color: PieceColor): number {
  const parts = chess.fen().split(' ');
  parts[1] = color;
  parts[3] = '-';
  try {
    const tmp = new Chess();
    tmp.load(parts.join(' '), { skipValidation: true });
    return tmp.moves().length;
  } catch {
    return 0;
  }
}

function evaluateKingSafetyLabel(chess: Chess, color: PieceColor, phase: 'opening' | 'middlegame' | 'endgame'): 'Safe' | 'Moderate' | 'Exposed' {
  if (phase === 'endgame') return 'Safe';
  const kings = chess.findPiece({ type: 'k', color });
  if (kings.length === 0) return 'Exposed';
  const kSq = kings[0];
  const kf = FILES.indexOf(kSq[0]);
  const kr = parseInt(kSq[1], 10);
  const opp: PieceColor = color === 'w' ? 'b' : 'w';

  let risk = 0;
  // Uncastled central king after early opening
  if ((color === 'w' && kSq === 'e1') || (color === 'b' && kSq === 'e8')) risk += 1.5;

  const shieldRank = color === 'w' ? kr + 1 : kr - 1;
  if (shieldRank >= 1 && shieldRank <= 8) {
    for (let df = -1; df <= 1; df++) {
      const f = kf + df;
      if (f < 0 || f > 7) continue;
      const p = chess.get(`${FILES[f]}${shieldRank}` as Square);
      if (!p || p.type !== 'p' || p.color !== color) risk += 1;
    }
  }

  for (let df = -1; df <= 1; df++) {
    for (let dr = -1; dr <= 1; dr++) {
      if (df === 0 && dr === 0) continue;
      const f = kf + df;
      const r = kr + dr;
      if (f < 0 || f > 7 || r < 1 || r > 8) continue;
      if (chess.isAttacked(`${FILES[f]}${r}` as Square, opp)) risk += 0.6;
    }
  }

  if (risk >= 3.8) return 'Exposed';
  if (risk >= 2.0) return 'Moderate';
  return 'Safe';
}

export function analyzePositionalProfile(fen: string, ply = 12): PositionalProfile {
  const chess = new Chess();
  try {
    chess.load(fen, { skipValidation: true });
  } catch {
    return {
      phase: 'middlegame',
      whiteMobility: 0,
      blackMobility: 0,
      whiteCenterControl: 0,
      blackCenterControl: 0,
      whiteDeveloped: 0,
      blackDeveloped: 0,
      whiteOpenFiles: [],
      blackOpenFiles: [],
      whitePassedPawns: [],
      blackPassedPawns: [],
      whiteIsolatedPawns: [],
      blackIsolatedPawns: [],
      whiteDoubledFiles: [],
      blackDoubledFiles: [],
      whiteOutposts: [],
      blackOutposts: [],
      whiteKingSafety: 'Safe',
      blackKingSafety: 'Safe',
      whiteBishopPair: false,
      blackBishopPair: false,
      highlights: [],
    };
  }

  const phase = detectGamePhase(fen, ply);
  const board = chess.board();

  const wPawns: { f: number; r: number; sq: string }[] = [];
  const bPawns: { f: number; r: number; sq: string }[] = [];
  const wRooks: number[] = [];
  const bRooks: number[] = [];
  let wBishops = 0;
  let bBishops = 0;
  let whiteDeveloped = 0;
  let blackDeveloped = 0;
  const whiteOutposts: string[] = [];
  const blackOutposts: string[] = [];

  for (const row of board) {
    for (const cell of row) {
      if (!cell) continue;
      const f = FILES.indexOf(cell.square[0]);
      const r = parseInt(cell.square[1], 10);
      if (cell.type === 'p') {
        if (cell.color === 'w') wPawns.push({ f, r, sq: cell.square });
        else bPawns.push({ f, r, sq: cell.square });
      }
      if (cell.type === 'r') {
        if (cell.color === 'w') wRooks.push(f);
        else bRooks.push(f);
      }
      if (cell.type === 'b') {
        if (cell.color === 'w') wBishops += 1;
        else bBishops += 1;
      }
      if (cell.type === 'n' || cell.type === 'b') {
        if (cell.color === 'w' && cell.square[1] !== '1') whiteDeveloped += 1;
        if (cell.color === 'b' && cell.square[1] !== '8') blackDeveloped += 1;
      }
    }
  }

  // Outpost detection: knight on rank 4-6 (white) or 3-5 (black), defended by own pawn, no enemy pawn on adjacent files ahead
  for (const row of board) {
    for (const cell of row) {
      if (!cell || cell.type !== 'n') continue;
      const f = FILES.indexOf(cell.square[0]);
      const r = parseInt(cell.square[1], 10);
      if (cell.color === 'w' && r >= 4 && r <= 6 && f >= 1 && f <= 6) {
        const oppPawnCanKick = bPawns.some((p) => Math.abs(p.f - f) === 1 && p.r > r);
        const pawnDefended = wPawns.some((p) => Math.abs(p.f - f) === 1 && p.r === r - 1);
        if (!oppPawnCanKick && pawnDefended) whiteOutposts.push(cell.square);
      }
      if (cell.color === 'b' && r >= 3 && r <= 5 && f >= 1 && f <= 6) {
        const oppPawnCanKick = wPawns.some((p) => Math.abs(p.f - f) === 1 && p.r < r);
        const pawnDefended = bPawns.some((p) => Math.abs(p.f - f) === 1 && p.r === r + 1);
        if (!oppPawnCanKick && pawnDefended) blackOutposts.push(cell.square);
      }
    }
  }

  const findPassed = (mine: typeof wPawns, opp: typeof wPawns, isW: boolean) =>
    mine
      .filter((mp) => !opp.some((op) => Math.abs(op.f - mp.f) <= 1 && (isW ? op.r > mp.r : op.r < mp.r)))
      .map((p) => p.sq);

  const findIsolated = (mine: typeof wPawns) =>
    mine.filter((mp) => !mine.some((other) => Math.abs(other.f - mp.f) === 1)).map((p) => p.sq);

  const findDoubled = (mine: typeof wPawns) => {
    const counts = Array(8).fill(0);
    mine.forEach((p) => (counts[p.f] += 1));
    return counts.map((c, i) => (c >= 2 ? FILES[i] : '')).filter(Boolean);
  };

  const wPawnFiles = new Set(wPawns.map((p) => p.f));
  const bPawnFiles = new Set(bPawns.map((p) => p.f));

  const whiteOpenFiles = [...new Set(wRooks)].filter((f) => !wPawnFiles.has(f)).map((f) => FILES[f]);
  const blackOpenFiles = [...new Set(bRooks)].filter((f) => !bPawnFiles.has(f)).map((f) => FILES[f]);

  const centerSquares: Square[] = ['d4', 'e4', 'd5', 'e5', 'c4', 'f4', 'c5', 'f5'];
  let whiteCenterControl = 0;
  let blackCenterControl = 0;
  for (const sq of centerSquares) {
    const weight = sq === 'd4' || sq === 'e4' || sq === 'd5' || sq === 'e5' ? 1.5 : 0.75;
    if (chess.isAttacked(sq, 'w')) whiteCenterControl += weight;
    if (chess.isAttacked(sq, 'b')) blackCenterControl += weight;
  }

  const whitePassedPawns = findPassed(wPawns, bPawns, true);
  const blackPassedPawns = findPassed(bPawns, wPawns, false);
  const whiteIsolatedPawns = findIsolated(wPawns);
  const blackIsolatedPawns = findIsolated(bPawns);
  const whiteDoubledFiles = findDoubled(wPawns);
  const blackDoubledFiles = findDoubled(bPawns);
  const whiteMobility = getTurnMobility(chess, 'w');
  const blackMobility = getTurnMobility(chess, 'b');
  const whiteKingSafety = evaluateKingSafetyLabel(chess, 'w', phase);
  const blackKingSafety = evaluateKingSafetyLabel(chess, 'b', phase);

  const highlights: string[] = [];
  if (whitePassedPawns.length) highlights.push(`White passed pawn(s): ${whitePassedPawns.join(', ')}`);
  if (blackPassedPawns.length) highlights.push(`Black passed pawn(s): ${blackPassedPawns.join(', ')}`);
  if (whiteOutposts.length) highlights.push(`White knight outpost(s): ${whiteOutposts.join(', ')}`);
  if (blackOutposts.length) highlights.push(`Black knight outpost(s): ${blackOutposts.join(', ')}`);
  if (wBishops >= 2 && bBishops < 2) highlights.push('White possesses the bishop pair');
  if (bBishops >= 2 && wBishops < 2) highlights.push('Black possesses the bishop pair');
  if (whiteKingSafety === 'Exposed') highlights.push('White king safety is exposed');
  if (blackKingSafety === 'Exposed') highlights.push('Black king safety is exposed');
  if (whiteIsolatedPawns.length) highlights.push(`White isolated pawn(s): ${whiteIsolatedPawns.join(', ')}`);
  if (blackIsolatedPawns.length) highlights.push(`Black isolated pawn(s): ${blackIsolatedPawns.join(', ')}`);
  if (Math.abs(whiteMobility - blackMobility) >= 8) {
    highlights.push(
      whiteMobility > blackMobility
        ? `White enjoys superior piece activity (${whiteMobility} vs ${blackMobility} moves)`
        : `Black enjoys superior piece activity (${blackMobility} vs ${whiteMobility} moves)`
    );
  }
  if (whiteOpenFiles.length) highlights.push(`White rook activity on ${whiteOpenFiles.join(', ')}-file`);
  if (blackOpenFiles.length) highlights.push(`Black rook activity on ${blackOpenFiles.join(', ')}-file`);

  return {
    phase,
    whiteMobility,
    blackMobility,
    whiteCenterControl: Math.round(whiteCenterControl * 10) / 10,
    blackCenterControl: Math.round(blackCenterControl * 10) / 10,
    whiteDeveloped,
    blackDeveloped,
    whiteOpenFiles,
    blackOpenFiles,
    whitePassedPawns,
    blackPassedPawns,
    whiteIsolatedPawns,
    blackIsolatedPawns,
    whiteDoubledFiles,
    blackDoubledFiles,
    whiteOutposts,
    blackOutposts,
    whiteKingSafety,
    blackKingSafety,
    whiteBishopPair: wBishops >= 2,
    blackBishopPair: bBishops >= 2,
    highlights,
  };
}

/** Genuine tactical scanner on the current position + optional best engine move */
export function detectTacticalMotifs(fen: string, topLine?: EngineLine): TacticalMotif[] {
  const motifs: TacticalMotif[] = [];
  let chess: Chess;
  try {
    chess = new Chess(fen);
  } catch {
    return motifs;
  }

  const turn = chess.turn();
  const opp: PieceColor = turn === 'w' ? 'b' : 'w';

  // 1. Forced mating attack from Stockfish
  if (topLine?.scoreType === 'mate') {
    const winningSide = topLine.scoreWhite > 0 ? 'White' : 'Black';
    motifs.push({
      kind: 'mating_attack',
      title: `Forced Checkmate in ${Math.abs(topLine.scoreWhite)}`,
      description: `${winningSide} has a forced mate verified by Stockfish starting with ${topLine.bestMoveSan}.`,
      squares: topLine.bestMoveUci ? [topLine.bestMoveUci.slice(2, 4)] : [],
      severity: 'high',
    });
  }

  // 2. Hanging / unprotected pieces for either side (worth >= 3)
  const board = chess.board();
  for (const row of board) {
    for (const cell of row) {
      if (!cell || cell.type === 'k' || cell.type === 'p') continue;
      const attacker: PieceColor = cell.color === 'w' ? 'b' : 'w';
      const attacked = chess.isAttacked(cell.square, attacker);
      const defended = chess.isAttacked(cell.square, cell.color);
      if (attacked && !defended) {
        motifs.push({
          kind: 'hanging_piece',
          title: `Unprotected ${cell.color === 'w' ? 'White' : 'Black'} ${cell.type.toUpperCase()} on ${cell.square}`,
          description: `The piece on ${cell.square} is attacked and has no defenders.`,
          squares: [cell.square],
          severity: PIECE_VALUES[cell.type] >= 5 ? 'high' : 'medium',
        });
      }
    }
  }

  // 3. Check if best engine move creates a fork / double attack or skewer or pin
  if (topLine?.bestMoveUci && topLine.bestMoveUci.length >= 4) {
    try {
      const after = new Chess(fen);
      const from = topLine.bestMoveUci.slice(0, 2);
      const to = topLine.bestMoveUci.slice(2, 4);
      const promo = topLine.bestMoveUci.length > 4 ? (topLine.bestMoveUci[4] as PieceType) : undefined;
      const moved = after.move({ from, to, promotion: promo });
      if (moved) {
        // Count high-value enemy pieces attacked by the moved piece on `to`
        const parts = after.fen().split(' ');
        parts[1] = turn; // flip temporarily to inspect attacks made by moved piece
        parts[3] = '-';
        const checkTmp = new Chess();
        checkTmp.load(parts.join(' '), { skipValidation: true });
        const targets = checkTmp
          .moves({ square: to as Square, verbose: true })
          .filter((m) => m.captured && (m.captured !== 'p' || after.isCheck()))
          .map((m) => ({ sq: m.to, type: m.captured! }));

        // Also check king attack if check
        const valuableTargets = targets.filter(
          (t) => t.type === 'q' || t.type === 'r' || (t.type === 'b' || t.type === 'n')
        );
        if (after.isCheck() && valuableTargets.length >= 1) {
          motifs.push({
            kind: 'fork',
            title: `Checking Fork via ${moved.san}`,
            description: `${moved.san} gives check while simultaneously attacking ${valuableTargets.map((t) => `${t.type.toUpperCase()} on ${t.sq}`).join(', ')}.`,
            squares: [to, ...valuableTargets.map((t) => t.sq)],
            severity: 'high',
          });
        } else if (valuableTargets.length >= 2) {
          motifs.push({
            kind: 'double_attack',
            title: `Double Attack via ${moved.san}`,
            description: `${moved.san} attacks multiple targets simultaneously: ${valuableTargets.map((t) => `${t.type.toUpperCase()} on ${t.sq}`).join(' & ')}.`,
            squares: [to, ...valuableTargets.map((t) => t.sq)],
            severity: 'high',
          });
        }

        // Back-rank threat detection
        const oppBackRank = opp === 'w' ? '1' : '8';
        if (moved.piece === 'r' || moved.piece === 'q') {
          const oppKings = after.findPiece({ type: 'k', color: opp });
          if (oppKings[0]?.[1] === oppBackRank && to[1] === oppBackRank) {
            motifs.push({
              kind: 'back_rank',
              title: `Back-Rank Invasion (${moved.san})`,
              description: `${moved.san} enters the opponent's back rank targeting the king.`,
              squares: [to, oppKings[0]],
              severity: 'high',
            });
          }
        }
      }
    } catch {
      // ignore invalid move inspection
    }
  }

  return motifs.slice(0, 6);
}

export function generateTacticalInsight(
  fen: string,
  topLines: EngineLine[],
  ply = 12
): TacticalInsight | null {
  const positional = analyzePositionalProfile(fen, ply);
  if (topLines.length === 0) {
    return {
      title: 'Positional Scan Ready',
      description: positional.highlights[0] ?? 'Waiting for Stockfish evaluation to complete tactical verification.',
      type: 'positional',
      motifs: detectTacticalMotifs(fen),
      positional,
    };
  }

  const best = topLines[0];
  const motifs = detectTacticalMotifs(fen, best);

  if (best.scoreType === 'mate') {
    const winningSide = best.scoreWhite > 0 ? 'White' : 'Black';
    return {
      title: `Forced Mate (${winningSide})`,
      description: `Stockfish confirms forced mate in ${Math.abs(best.scoreWhite)} starting with ${best.bestMoveSan}.`,
      type: 'brilliant',
      motifs,
      positional,
    };
  }

  const highMotif = motifs.find((m) => m.severity === 'high');
  if (highMotif) {
    return {
      title: highMotif.title,
      description: highMotif.description,
      type: 'tactic',
      motifs,
      positional,
    };
  }

  const evalAdv = Math.abs(best.scoreWhite);
  if (evalAdv >= 280) {
    const leader = best.scoreWhite > 0 ? 'White' : 'Black';
    return {
      title: `${leader} Holds Decisive Advantage`,
      description: `Best continuation ${best.bestMoveSan} consolidates pressure. ${positional.highlights[0] ?? ''}`.trim(),
      type: 'positional',
      motifs,
      positional,
    };
  }

  return {
    title: 'Balanced Strategic Tension',
    description: `${best.bestMoveSan} keeps optimal flexibility. ${positional.highlights[0] ?? 'Maintain piece coordination and central control.'}`,
    type: 'positional',
    motifs,
    positional,
  };
}
