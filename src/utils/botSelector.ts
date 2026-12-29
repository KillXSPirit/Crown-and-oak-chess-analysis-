import { Chess, type PieceSymbol, type Square } from 'chess.js';
import type { BotPlayingStyle, EngineLine, PieceColor, PieceType } from '../types/chess';
import { eloToStockfishConfig } from './stockfishEngine';

export interface BotStyleMeta {
  id: BotPlayingStyle;
  label: string;
  description: string;
}

export const BOT_STYLES: BotStyleMeta[] = [
  {
    id: 'universal',
    label: 'Universal',
    description: 'Balanced, flexible chess adapting smoothly between strategy, defense, and sharp tactics.',
  },
  {
    id: 'positional',
    label: 'Positional',
    description: 'Targets outposts, bishop pair, healthy pawn structure, open files, and long-term control.',
  },
  {
    id: 'aggressive',
    label: 'Aggressive',
    description: 'Builds kingside pressure, opposite-side pawn storms, initiative, and sound attacking sacrifices.',
  },
  {
    id: 'tactical',
    label: 'Tactical',
    description: 'Hunts concrete combinations, forks, pins, checks, active captures, and winning sacrifices.',
  },
  {
    id: 'defensive',
    label: 'Defensive',
    description: 'Prophylaxis, sturdy king shelter, simplifying threats, and finding resilient defensive resources.',
  },
  {
    id: 'creative',
    label: 'Creative',
    description: 'Favors dynamic imbalances, unusual yet objectively sound ideas, and practical challenges.',
  },
];

const PIECE_VAL_CP: Record<PieceSymbol, number> = {
  p: 100,
  n: 320,
  b: 335,
  r: 500,
  q: 900,
  k: 0,
};

const CENTER_SQ = new Set(['d4', 'e4', 'd5', 'e5']);
const EXTENDED_CENTER_SQ = new Set(['c3', 'd3', 'e3', 'f3', 'c4', 'f4', 'c5', 'f5', 'c6', 'd6', 'e6', 'f6']);

interface BoardMetrics {
  materialCp: Record<PieceColor, number>;
  nonPawnMaterialCp: Record<PieceColor, number>;
  queensCount: Record<PieceColor, number>;
  bishopsCount: Record<PieceColor, number>;
  kingSquare: Record<PieceColor, { file: number; rank: number } | null>;
  pawnCountsByFile: Record<PieceColor, number[]>;
  passedPawns: Record<PieceColor, { file: number; rank: number }[]>;
  doubledPawns: Record<PieceColor, number>;
  isolatedPawns: Record<PieceColor, number>;
  openFilesWithRook: Record<PieceColor, number>;
  semiOpenFilesWithRook: Record<PieceColor, number>;
  rooksBehindPassed: Record<PieceColor, number>;
  outposts: Record<PieceColor, number>;
  centerPieces: Record<PieceColor, number>;
  extendedCenterPieces: Record<PieceColor, number>;
  developedMinors: Record<PieceColor, number>;
  kingShelter: Record<PieceColor, number>;
  enemyPiecesNearKing: Record<PieceColor, number>;
  isEndgame: boolean;
  isOpening: boolean;
  phase: 'opening' | 'middlegame' | 'endgame';
}

function fileIndexOf(fileChar: string): number {
  return fileChar.charCodeAt(0) - 97;
}

/**
 * Single-pass fast positional feature extractor directly over chess.board()
 * without spawning extra Chess() instances or JSON serializations.
 */
function extractBoardMetrics(chess: Chess): BoardMetrics {
  const board = chess.board();
  const materialCp: Record<PieceColor, number> = { w: 0, b: 0 };
  const nonPawnMaterialCp: Record<PieceColor, number> = { w: 0, b: 0 };
  const queensCount: Record<PieceColor, number> = { w: 0, b: 0 };
  const bishopsCount: Record<PieceColor, number> = { w: 0, b: 0 };
  const kingSquare: Record<PieceColor, { file: number; rank: number } | null> = { w: null, b: null };
  const pawnCountsByFile: Record<PieceColor, number[]> = {
    w: [0, 0, 0, 0, 0, 0, 0, 0],
    b: [0, 0, 0, 0, 0, 0, 0, 0],
  };
  const pawns: Record<PieceColor, { file: number; rank: number }[]> = { w: [], b: [] };
  const rooks: Record<PieceColor, { file: number; rank: number }[]> = { w: [], b: [] };
  const knights: Record<PieceColor, { file: number; rank: number }[]> = { w: [], b: [] };
  const nonKingPieces: Record<PieceColor, { file: number; rank: number; type: PieceSymbol }[]> = { w: [], b: [] };
  const centerPieces: Record<PieceColor, number> = { w: 0, b: 0 };
  const extendedCenterPieces: Record<PieceColor, number> = { w: 0, b: 0 };
  const developedMinors: Record<PieceColor, number> = { w: 0, b: 0 };

  for (let r = 0; r < 8; r++) {
    const rankNum = 8 - r;
    const row = board[r];
    for (let f = 0; f < 8; f++) {
      const sqObj = row[f];
      if (!sqObj) continue;
      const c = sqObj.color;
      const t = sqObj.type;
      const sqName = `${String.fromCharCode(97 + f)}${rankNum}`;

      materialCp[c] += PIECE_VAL_CP[t];
      if (t !== 'p' && t !== 'k') {
        nonPawnMaterialCp[c] += PIECE_VAL_CP[t];
        nonKingPieces[c].push({ file: f, rank: rankNum, type: t });
      }
      if (t === 'q') queensCount[c]++;
      if (t === 'b') bishopsCount[c]++;
      if (t === 'k') kingSquare[c] = { file: f, rank: rankNum };
      if (t === 'p') {
        pawnCountsByFile[c][f]++;
        pawns[c].push({ file: f, rank: rankNum });
      }
      if (t === 'r') rooks[c].push({ file: f, rank: rankNum });
      if (t === 'n') knights[c].push({ file: f, rank: rankNum });

      if (CENTER_SQ.has(sqName)) centerPieces[c] += t === 'p' ? 1.2 : 1;
      else if (EXTENDED_CENTER_SQ.has(sqName)) extendedCenterPieces[c] += t === 'p' ? 0.5 : 0.7;

      if ((t === 'n' || t === 'b') && ((c === 'w' && rankNum > 1) || (c === 'b' && rankNum < 8))) {
        developedMinors[c]++;
      }
    }
  }

  const totalNonPawn = nonPawnMaterialCp.w + nonPawnMaterialCp.b;
  const queensOff = queensCount.w === 0 && queensCount.b === 0;
  const isEndgame = queensOff ? totalNonPawn <= 3000 : totalNonPawn <= 2400;
  const isOpening = !isEndgame && (developedMinors.w < 3 || developedMinors.b < 3);
  const phase: BoardMetrics['phase'] = isEndgame ? 'endgame' : isOpening ? 'opening' : 'middlegame';

  const doubledPawns: Record<PieceColor, number> = { w: 0, b: 0 };
  const isolatedPawns: Record<PieceColor, number> = { w: 0, b: 0 };
  const passedPawns: Record<PieceColor, { file: number; rank: number }[]> = { w: [], b: [] };
  const openFilesWithRook: Record<PieceColor, number> = { w: 0, b: 0 };
  const semiOpenFilesWithRook: Record<PieceColor, number> = { w: 0, b: 0 };
  const rooksBehindPassed: Record<PieceColor, number> = { w: 0, b: 0 };
  const outposts: Record<PieceColor, number> = { w: 0, b: 0 };
  const kingShelter: Record<PieceColor, number> = { w: 0, b: 0 };
  const enemyPiecesNearKing: Record<PieceColor, number> = { w: 0, b: 0 };

  for (const c of ['w', 'b'] as PieceColor[]) {
    const opp: PieceColor = c === 'w' ? 'b' : 'w';
    const myFiles = pawnCountsByFile[c];
    const oppFiles = pawnCountsByFile[opp];

    for (let f = 0; f < 8; f++) {
      if (myFiles[f] > 1) doubledPawns[c] += myFiles[f] - 1;
      if (myFiles[f] > 0) {
        const hasLeft = f > 0 && myFiles[f - 1] > 0;
        const hasRight = f < 7 && myFiles[f + 1] > 0;
        if (!hasLeft && !hasRight) isolatedPawns[c] += myFiles[f];
      }
    }

    for (const p of pawns[c]) {
      const hasBlocker = pawns[opp].some((ep) => {
        if (Math.abs(ep.file - p.file) > 1) return false;
        return c === 'w' ? ep.rank > p.rank : ep.rank < p.rank;
      });
      if (!hasBlocker) passedPawns[c].push(p);
    }

    for (const rk of rooks[c]) {
      if (myFiles[rk.file] === 0) {
        if (oppFiles[rk.file] === 0) openFilesWithRook[c]++;
        else semiOpenFilesWithRook[c]++;
      }
      const behindPassed = passedPawns[c].some(
        (pp) => pp.file === rk.file && (c === 'w' ? rk.rank < pp.rank : rk.rank > pp.rank)
      );
      if (behindPassed) rooksBehindPassed[c]++;
    }

    // Knight outpost: enemy pawns cannot attack square, supported or advanced on 4th-6th rank
    for (const kn of knights[c]) {
      const onGoodRank = c === 'w' ? kn.rank >= 4 && kn.rank <= 6 : kn.rank <= 5 && kn.rank >= 3;
      if (!onGoodRank) continue;
      const enemyCanAttack = pawns[opp].some((ep) => {
        if (Math.abs(ep.file - kn.file) !== 1) return false;
        return c === 'w' ? ep.rank > kn.rank : ep.rank < kn.rank;
      });
      const supportedByPawn = pawns[c].some((mp) => {
        if (Math.abs(mp.file - kn.file) !== 1) return false;
        return c === 'w' ? mp.rank === kn.rank - 1 : mp.rank === kn.rank + 1;
      });
      if (!enemyCanAttack && supportedByPawn) outposts[c]++;
    }

    const ks = kingSquare[c];
    if (ks) {
      for (const mp of pawns[c]) {
        if (Math.abs(mp.file - ks.file) <= 1) {
          const forwardDist = c === 'w' ? mp.rank - ks.rank : ks.rank - mp.rank;
          if (forwardDist === 1) kingShelter[c] += 2;
          else if (forwardDist === 2) kingShelter[c] += 1;
        }
      }
      for (const ep of nonKingPieces[opp]) {
        const dist = Math.max(Math.abs(ep.file - ks.file), Math.abs(ep.rank - ks.rank));
        if (dist <= 3) {
          enemyPiecesNearKing[c] += ep.type === 'q' ? 2.6 : ep.type === 'r' ? 1.5 : 1.1;
        }
      }
    }
  }

  return {
    materialCp,
    nonPawnMaterialCp,
    queensCount,
    bishopsCount,
    kingSquare,
    pawnCountsByFile,
    passedPawns,
    doubledPawns,
    isolatedPawns,
    openFilesWithRook,
    semiOpenFilesWithRook,
    rooksBehindPassed,
    outposts,
    centerPieces,
    extendedCenterPieces,
    developedMinors,
    kingShelter,
    enemyPiecesNearKing,
    isEndgame,
    isOpening,
    phase,
  };
}

function kingCentralizationScore(k: { file: number; rank: number } | null): number {
  if (!k) return 0;
  const df = Math.abs(k.file - 3.5);
  const dr = Math.abs(k.rank - 3.5);
  return Math.max(0, 7 - (df + dr));
}

function isOppositeSideCastled(m: BoardMetrics): boolean {
  if (!m.kingSquare.w || !m.kingSquare.b) return false;
  const wf = m.kingSquare.w.file;
  const bf = m.kingSquare.b.file;
  return (wf <= 2 && bf >= 5) || (wf >= 5 && bf <= 2);
}

/**
 * Selects a real, legal move from Stockfish MultiPV candidates using the chosen
 * playing personality, chess principles (pawn structure, files, outposts, king safety,
 * opposite-side castling, endgame simplification, repetition avoidance, sacrifices),
 * and calibrated ELO accuracy.
 */
export function selectBotMoveByStyle(params: {
  fen: string;
  candidates: EngineLine[];
  style: BotPlayingStyle;
  elo: number;
  recentFens?: string[];
  ply?: number;
}): { line: EngineLine; reasoning: string } | null {
  const { fen, candidates, style, elo, recentFens = [], ply = 0 } = params;
  if (candidates.length === 0) return null;

  const sorted = [...candidates].sort((a, b) => a.multipv - b.multipv);
  const top = sorted[0];

  let chess: Chess;
  try {
    chess = new Chess(fen);
  } catch {
    return { line: top, reasoning: 'Top Stockfish line' };
  }

  const sideToMove: PieceColor = chess.turn();
  const opp: PieceColor = sideToMove === 'w' ? 'b' : 'w';
  const eloCfg = eloToStockfishConfig(elo);

  // Never miss a forced winning mate at any style or rating (unless very low Elo with no better move)
  if (top.scoreType === 'mate') {
    const topMateMover = sideToMove === 'w' ? top.scoreWhite : -top.scoreWhite;
    if (topMateMover > 0) {
      return { line: top, reasoning: `Forced mate in ${topMateMover}` };
    }
  }

  // Also check if another candidate has a faster forced mate
  for (const cand of sorted) {
    if (cand.scoreType === 'mate') {
      const mMover = sideToMove === 'w' ? cand.scoreWhite : -cand.scoreWhite;
      if (mMover > 0) {
        return { line: cand, reasoning: `Forced mate in ${mMover}` };
      }
    }
  }

  if (sorted.length === 1) {
    return { line: top, reasoning: 'Top Stockfish line' };
  }

  const before = extractBoardMetrics(chess);
  const topScoreMover = sideToMove === 'w' ? top.scoreWhite : -top.scoreWhite;
  const oppSideCastled = isOppositeSideCastled(before);
  const materialDiffBefore = before.materialCp[sideToMove] - before.materialCp[opp];
  const recentFenKeys = new Set(recentFens.slice(-8).map((f) => f.split(' ').slice(0, 4).join(' ')));
  const beforeMobility = chess.moves().length;

  // Base tolerance strictly controlled by ELO (never hangs pieces blindly at high ratings)
  const styleExtra = style === 'creative' ? 18 : style === 'universal' ? 0 : 12;
  const toleranceCp =
    style === 'universal' && elo >= 2800
      ? Math.min(14, eloCfg.cpTolerance)
      : Math.min(240, eloCfg.cpTolerance + styleExtra);

  const scoredCandidates: Array<{ line: EngineLine; composite: number; reason: string; dropCp: number }> = [];

  for (const line of sorted) {
    if (line.scoreType === 'mate') {
      const mMover = sideToMove === 'w' ? line.scoreWhite : -line.scoreWhite;
      if (mMover < 0) continue; // Avoid walking into forced mate!
    }

    const scoreMover = sideToMove === 'w' ? line.scoreWhite : -line.scoreWhite;
    const dropCp = topScoreMover - scoreMover;
    if (dropCp > toleranceCp) continue;

    const uci = line.bestMoveUci;
    if (!uci || uci.length < 4) continue;
    const from = uci.slice(0, 2) as Square;
    const to = uci.slice(2, 4) as Square;
    const promotion = uci.length > 4 ? (uci[4] as PieceType) : undefined;

    let move;
    try {
      move = chess.move({ from, to, promotion });
    } catch {
      continue;
    }
    if (!move) continue;

    const afterFenKey = chess.fen().split(' ').slice(0, 4).join(' ');
    const after = extractBoardMetrics(chess);
    const givesCheck = move.san.includes('+') || move.san.includes('#');
    const isCapture = Boolean(move.captured);
    const isCastle = move.isKingsideCastle() || move.isQueensideCastle();
    const isQuiet = !isCapture && !givesCheck && !move.promotion;
    const oppRepliesAfter = chess.moves();
    const oppMobilityAfter = oppRepliesAfter.length;
    const oppChecksAfter = oppRepliesAfter.reduce(
      (acc, san) => (san.includes('+') || san.includes('#') ? acc + 1 : acc),
      0
    );

    chess.undo();

    // Feature deltas
    const myMatDelta = (after.materialCp[sideToMove] - after.materialCp[opp]) - materialDiffBefore;
    const isSacrificeCandidate = myMatDelta <= -100;
    const isSoundSac = isSacrificeCandidate && scoreMover >= -35 && dropCp <= 45;
    const isSpeculativeSac = isSacrificeCandidate && scoreMover >= -110 && dropCp <= 65;

    const centerDelta =
      (after.centerPieces[sideToMove] + after.extendedCenterPieces[sideToMove] * 0.5) -
      (before.centerPieces[sideToMove] + before.extendedCenterPieces[sideToMove] * 0.5);
    const outpostDelta = after.outposts[sideToMove] - before.outposts[sideToMove];
    const openFileDelta =
      (after.openFilesWithRook[sideToMove] + after.semiOpenFilesWithRook[sideToMove] * 0.5) -
      (before.openFilesWithRook[sideToMove] + before.semiOpenFilesWithRook[sideToMove] * 0.5);
    const passedDelta = after.passedPawns[sideToMove].length - before.passedPawns[sideToMove].length;
    const rookBehindDelta = after.rooksBehindPassed[sideToMove] - before.rooksBehindPassed[sideToMove];
    const structDelta =
      (before.doubledPawns[sideToMove] - after.doubledPawns[sideToMove]) +
      (before.isolatedPawns[sideToMove] - after.isolatedPawns[sideToMove]);
    const bishopPairBonus = after.bishopsCount[sideToMove] >= 2 && before.bishopsCount[opp] < 2 ? 1 : 0;
    const shelterDelta = after.kingShelter[sideToMove] - before.kingShelter[sideToMove];
    const kingAttackDelta = after.enemyPiecesNearKing[opp] - before.enemyPiecesNearKing[opp];
    const myDangerDelta = after.enemyPiecesNearKing[sideToMove] - before.enemyPiecesNearKing[sideToMove];
    const devDelta = after.developedMinors[sideToMove] - before.developedMinors[sideToMove];
    const myKingCenterDelta =
      kingCentralizationScore(after.kingSquare[sideToMove]) -
      kingCentralizationScore(before.kingSquare[sideToMove]);
    const totalMaterialDropped =
      (before.nonPawnMaterialCp.w + before.nonPawnMaterialCp.b) -
      (after.nonPawnMaterialCp.w + after.nonPawnMaterialCp.b);

    let bonus = 0;
    let reason = 'Top Stockfish line';

    // Universal chess quality guards (human-like sanity across all styles)
    // 1. Discourage premature queen moves in opening unless winning/forcing
    if (before.isOpening && ply < 12 && move.piece === 'q' && !isCapture && !givesCheck && dropCp > 8) {
      bonus -= 22;
    }
    // 2. Discourage pointless checks that give up advantage or let opponent develop
    if (givesCheck && !isCapture && oppChecksAfter === 0 && dropCp > 18) {
      bonus -= 14;
    }
    // 3. Avoid pointless repetition unless defending a worse position
    if (recentFenKeys.has(afterFenKey) && scoreMover > -40) {
      bonus -= 36;
    }
    // 4. Castling / king safety incentive (strongest for Defensive/Positional, lighter for Aggressive/Tactical/Creative)
    if (isCastle) {
      const castleWeight =
        style === 'defensive' ? 24 : style === 'positional' ? 14 : style === 'universal' ? 12 : 4;
      bonus += before.isOpening ? castleWeight : Math.round(castleWeight * 0.6);
      reason = 'Secures king safety and connects rooks';
    }
    // 5. Simplification when comfortably ahead in material
    if (materialDiffBefore >= 200 && totalMaterialDropped >= 250 && dropCp <= 35) {
      bonus += style === 'defensive' ? 24 : 14;
      reason = 'Simplifies into winning position';
    }
    // 6. Endgame principles: activate king, push passed pawns, rook behind passer
    if (before.isEndgame) {
      bonus += myKingCenterDelta * 9 + passedDelta * 22 + rookBehindDelta * 18;
      if (move.piece === 'p' && after.passedPawns[sideToMove].some((p) => p.file === fileIndexOf(to[0]))) {
        bonus += 16;
        reason = 'Advances passed pawn in endgame';
      } else if (myKingCenterDelta > 0.5) {
        reason = 'Centralizes king for endgame';
      }
    }

    // Opposite-side castling pawn storm awareness
    const toFile = fileIndexOf(to[0]);
    const oppKingFile = before.kingSquare[opp]?.file ?? -9;
    const isPawnStorm =
      oppSideCastled && move.piece === 'p' && Math.abs(toFile - oppKingFile) <= 2 && !before.isEndgame;

    const acc = eloCfg.positionalAccuracy;

    if (style === 'universal') {
      // Pure strength with subtle preference for healthy structure & avoiding repetition
      bonus += (devDelta * 4 + centerDelta * 3 + openFileDelta * 4) * acc;
      if (isSoundSac && line.multipv === 1) {
        reason = 'Sound tactical sacrifice';
      } else if (outpostDelta > 0) {
        reason = 'Establishes active outpost';
      }
    } else if (style === 'positional') {
      bonus +=
        (centerDelta * 12 +
          outpostDelta * 26 +
          openFileDelta * 14 +
          structDelta * 12 +
          bishopPairBonus * 8 +
          devDelta * 10 +
          passedDelta * 18 +
          rookBehindDelta * 15 -
          oppMobilityAfter * 0.45 +
          shelterDelta * 5) *
        acc;
      if (isQuiet && dropCp <= 30) bonus += 8;
      if (outpostDelta > 0) reason = 'Secures strong knight outpost';
      else if (openFileDelta > 0.4) reason = 'Claims open file';
      else if (structDelta > 0) reason = 'Improves pawn structure';
      else if (centerDelta >= 0.7) reason = 'Strengthens central control';
      else if (isSoundSac) {
        bonus += 14;
        reason = 'Positional sacrifice for compensation';
      }
    } else if (style === 'aggressive') {
      bonus +=
        (kingAttackDelta * 18 +
          (givesCheck ? 20 : 0) +
          (isPawnStorm ? 26 : 0) +
          openFileDelta * 10 +
          devDelta * 8 +
          (isCapture ? 7 : 0) -
          (myDangerDelta > 1.5 ? 10 : 0)) *
        acc;
      if (isSoundSac) {
        bonus += 36;
        reason = 'Attacking sacrifice for initiative';
      } else if (isSpeculativeSac && elo < 2500) {
        bonus += 16;
        reason = 'Dynamic attacking sacrifice';
      } else if (isPawnStorm) {
        reason = 'Opposite-side castling pawn storm';
      } else if (kingAttackDelta >= 1) {
        reason = 'Increases pressure on enemy king';
      } else if (givesCheck) {
        reason = 'Forcing attacking check';
      }
    } else if (style === 'tactical') {
      bonus +=
        ((givesCheck ? 24 : 0) +
          (isCapture ? 18 : 0) +
          kingAttackDelta * 10 +
          (oppChecksAfter === 0 ? 5 : -8) +
          (move.promotion ? 30 : 0)) *
        acc;
      if (isSoundSac) {
        bonus += 38;
        reason = 'Sound tactical sacrifice';
      } else if (isCapture && givesCheck) {
        reason = 'Forcing capture with check';
      } else if (isCapture) {
        reason = 'Concrete tactical capture';
      } else if (givesCheck) {
        reason = 'Forcing tactical check';
      }
    } else if (style === 'defensive') {
      bonus +=
        (shelterDelta * 18 -
          myDangerDelta * 18 -
          oppMobilityAfter * 1.15 -
          oppChecksAfter * 9 +
          structDelta * 10 +
          (isCastle ? 18 : 0) +
          (totalMaterialDropped >= 250 && materialDiffBefore >= 0 ? 18 : 0)) *
        acc;
      if (myDangerDelta < -0.5) reason = 'Defuses opponent threats';
      else if (shelterDelta > 0) reason = 'Reinforces king safety';
      else if (oppMobilityAfter <= beforeMobility - 6) reason = 'Neutralizes counterplay';
    } else if (style === 'creative') {
      // Unusual, dynamic, objectively sound ideas: reward non-obvious #2/#3 lines, quiet flank/imbalance moves,
      // bishop-pair imbalances, passed-pawn creation, and sound compensation sacrifices.
      const nonTopNovelty = line.multipv >= 2 && dropCp <= Math.min(48, toleranceCp) ? 20 : 0;
      const flankActivity = !CENTER_SQ.has(to) && !isCapture && devDelta >= 0 ? 8 : 0;
      bonus +=
        (nonTopNovelty +
          flankActivity +
          outpostDelta * 16 +
          passedDelta * 20 +
          bishopPairBonus * 14 +
          kingAttackDelta * 10 +
          (isQuiet ? 9 : 0)) *
        acc;
      if (isSoundSac) {
        bonus += 30;
        reason = 'Creative sound sacrifice';
      } else if (nonTopNovelty > 0) {
        reason = 'Dynamic, unexpected alternative';
      } else if (flankActivity > 0 && isQuiet) {
        reason = 'Creative quiet imbalance';
      }
    }

    // Penalize dropping centipawns so quality always stays grounded in real evaluation
    const scorePenaltyWeight = style === 'universal' ? 1.25 : elo >= 2600 ? 1.0 : elo >= 1800 ? 0.85 : 0.65;
    const composite = scoreMover - dropCp * (scorePenaltyWeight - 1) + bonus;
    scoredCandidates.push({ line, composite, reason, dropCp });
  }

  if (scoredCandidates.length === 0) {
    return { line: top, reasoning: 'Top Stockfish line' };
  }

  scoredCandidates.sort((a, b) => b.composite - a.composite);

  // Realistic low/club Elo imperfection: controlled weighted pick strictly among scored candidates
  // inside toleranceCp (NEVER random weak/illegal blunders!)
  if (eloCfg.mistakeWeight > 0 && scoredCandidates.length >= 2 && Math.random() < eloCfg.mistakeWeight) {
    // Prefer a plausible #2/#3 alternative rather than the worst line
    const pool = scoredCandidates.slice(1, Math.min(3, scoredCandidates.length));
    const chosen = pool[Math.floor(Math.random() * pool.length)];
    if (chosen) {
      return {
        line: chosen.line,
        reasoning: elo < 1400 ? 'Natural club move' : chosen.reason,
      };
    }
  }

  return { line: scoredCandidates[0].line, reasoning: scoredCandidates[0].reason };
}

/**
 * Computes a natural human-like thinking delay (ms) so bots never teleport moves
 * instantaneously on top of the player's own piece animation.
 */
export function computeBotThinkDelayMs(params: {
  fen: string;
  ply: number;
  elo: number;
  animationSpeedMs: number;
  isBook: boolean;
}): number {
  const { fen, ply, elo, animationSpeedMs, isBook } = params;
  const animFloor = Math.max(180, animationSpeedMs) + 260;
  const jitter = Math.round(Math.random() * 260);

  if (isBook) {
    return Math.max(animFloor, 640 + jitter);
  }

  let legalCount = 24;
  let inCheck = false;
  try {
    const ch = new Chess(fen);
    legalCount = ch.moves().length;
    inCheck = ch.inCheck();
  } catch {
    legalCount = 24;
  }

  if (legalCount <= 1) {
    return Math.max(animFloor, 520 + Math.round(jitter * 0.4));
  }

  const openingTempo = ply < 10 ? 700 : 940;
  const complexityMs = Math.min(480, legalCount * 12);
  const checkPause = inCheck ? 220 : 0;
  const eloTempo = elo >= 2400 ? 180 : elo <= 1100 ? -120 : 0;

  return Math.max(animFloor, Math.min(2000, openingTempo + complexityMs + checkPause + eloTempo + jitter));
}
