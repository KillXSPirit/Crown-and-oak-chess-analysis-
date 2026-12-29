import { Chess, type PieceSymbol, type Square } from 'chess.js';
import type { BotPlayingStyle, EngineLine, PieceColor, PieceType } from '../types/chess';
import { eloToStockfishConfig } from './stockfishEngine';

export type BotStyleIconKey =
  | 'crown'
  | 'flame'
  | 'shield'
  | 'compass'
  | 'zap'
  | 'gem'
  | 'map'
  | 'swords'
  | 'hourglass'
  | 'anchor';

export interface BotStyleMeta {
  id: BotPlayingStyle;
  label: string;
  styleTag: string;
  description: string;
  iconKey: BotStyleIconKey;
}

export const BOT_STYLES: BotStyleMeta[] = [
  {
    id: 'universal',
    label: 'Universal',
    styleTag: 'Balanced · Adaptive',
    description: 'Balanced, well-rounded chess adapting naturally between strategy, defense, and sharp tactics.',
    iconKey: 'crown',
  },
  {
    id: 'aggressive',
    label: 'Aggressive',
    styleTag: 'Attacks · Initiative',
    description: 'Hunts king pressure, open attacking lines, opposite-side pawn storms, and sound sacrifices.',
    iconKey: 'flame',
  },
  {
    id: 'defensive',
    label: 'Defensive',
    styleTag: 'King Safety · Prophylaxis',
    description: 'Prioritizes king shelter, solid pawn structures, threat reduction, and resilient defense.',
    iconKey: 'shield',
  },
  {
    id: 'positional',
    label: 'Positional',
    styleTag: 'Structure · Outposts',
    description: 'Builds space, healthy pawn structures, strong outposts, bishop pair, and active pieces.',
    iconKey: 'compass',
  },
  {
    id: 'tactical',
    label: 'Tactical',
    styleTag: 'Combos · Forcing Moves',
    description: 'Searches for combinations, forks, pins, discovered attacks, checks, and forcing lines.',
    iconKey: 'zap',
  },
  {
    id: 'creative',
    label: 'Creative',
    styleTag: 'Unusual · Dynamic',
    description: 'Favors asymmetric imbalances, unexpected yet sound plans, and daring positional sacrifices.',
    iconKey: 'gem',
  },
  {
    id: 'strategic',
    label: 'Strategic',
    styleTag: 'Plans · Weaknesses',
    description: 'Executes long-term plans, improves piece harmony, targets holes, and creates weaknesses.',
    iconKey: 'map',
  },
  {
    id: 'counterattacking',
    label: 'Counterattacking',
    styleTag: 'Resilient · Strike Back',
    description: 'Absorbs controlled pressure and springs sharp central breaks and active counterplay.',
    iconKey: 'swords',
  },
  {
    id: 'endgame_specialist',
    label: 'Endgame Specialist',
    styleTag: 'King Activity · Technique',
    description: 'Steers into favorable endgames, activates the king early, and pushes passed pawns precisely.',
    iconKey: 'hourglass',
  },
  {
    id: 'solid',
    label: 'Solid',
    styleTag: 'Reliable · Low-Risk',
    description: 'Plays dependable, low-risk moves with clean structure and avoids unnecessary complications.',
    iconKey: 'anchor',
  },
];

export function getBotStyleMeta(style: BotPlayingStyle): BotStyleMeta {
  return BOT_STYLES.find((s) => s.id === style) ?? BOT_STYLES[0];
}

export interface PersonalitySearchProfile {
  multiPv: number;
  depthBonus: number;
  timeMultiplier: number;
  bookMaxPly: number;
}

/**
 * Calibrates Stockfish search width, phase depth emphasis, time allocation, and
 * opening book cutoff per personality while preserving the full 800-3200 Elo curve.
 */
export function getPersonalitySearchProfile(params: {
  style: BotPlayingStyle;
  elo: number;
  ply: number;
  isEndgame: boolean;
  inCheck: boolean;
  baseMultiPv: number;
  baseBookMaxPly: number;
}): PersonalitySearchProfile {
  const { style, elo, ply, isEndgame, inCheck, baseMultiPv, baseBookMaxPly } = params;

  let multiPv = baseMultiPv;
  let depthBonus = 0;
  let timeMultiplier = 1;
  let bookMaxPly = baseBookMaxPly;

  switch (style) {
    case 'universal':
      multiPv = elo >= 2900 ? 2 : Math.min(4, baseMultiPv);
      depthBonus = inCheck ? 1 : 0;
      break;
    case 'aggressive':
      multiPv = Math.max(3, baseMultiPv);
      depthBonus = inCheck || ply >= 14 ? 1 : 0;
      timeMultiplier = 1.08;
      bookMaxPly = Math.min(baseBookMaxPly, 12);
      break;
    case 'defensive':
      multiPv = Math.max(3, baseMultiPv);
      depthBonus = inCheck ? 1 : 0;
      timeMultiplier = 1.04;
      break;
    case 'positional':
      multiPv = Math.max(3, baseMultiPv);
      timeMultiplier = 1.05;
      break;
    case 'tactical':
      multiPv = Math.max(3, baseMultiPv);
      depthBonus = inCheck || !isEndgame ? 1 : 0;
      timeMultiplier = 1.12;
      bookMaxPly = Math.min(baseBookMaxPly, 10);
      break;
    case 'creative':
      multiPv = Math.max(4, baseMultiPv);
      timeMultiplier = 1.06;
      bookMaxPly = Math.min(baseBookMaxPly, 6);
      break;
    case 'strategic':
      multiPv = Math.max(4, baseMultiPv);
      depthBonus = !isEndgame && ply >= 12 ? 1 : 0;
      timeMultiplier = 1.08;
      break;
    case 'counterattacking':
      multiPv = Math.max(4, baseMultiPv);
      depthBonus = inCheck ? 1 : 0;
      timeMultiplier = 1.06;
      bookMaxPly = Math.min(baseBookMaxPly, 10);
      break;
    case 'endgame_specialist':
      multiPv = isEndgame ? Math.min(3, baseMultiPv) : Math.max(3, baseMultiPv);
      depthBonus = isEndgame ? 3 : ply >= 32 ? 1 : 0;
      timeMultiplier = isEndgame ? 1.18 : 1.0;
      break;
    case 'solid':
      multiPv = elo >= 2500 ? 2 : Math.min(3, baseMultiPv);
      timeMultiplier = 0.96;
      bookMaxPly = baseBookMaxPly;
      break;
  }

  return {
    multiPv: Math.max(1, Math.min(5, multiPv)),
    depthBonus,
    timeMultiplier,
    bookMaxPly,
  };
}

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
  rooksOnSeventh: Record<PieceColor, number>;
  doubledRooksOnFile: Record<PieceColor, number>;
  rooksBehindPassed: Record<PieceColor, number>;
  outposts: Record<PieceColor, number>;
  centerPieces: Record<PieceColor, number>;
  extendedCenterPieces: Record<PieceColor, number>;
  spaceCount: Record<PieceColor, number>;
  enemyInOurHalf: Record<PieceColor, number>;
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
  const rookCountsByFile: Record<PieceColor, number[]> = {
    w: [0, 0, 0, 0, 0, 0, 0, 0],
    b: [0, 0, 0, 0, 0, 0, 0, 0],
  };
  const pawns: Record<PieceColor, { file: number; rank: number }[]> = { w: [], b: [] };
  const rooks: Record<PieceColor, { file: number; rank: number }[]> = { w: [], b: [] };
  const knights: Record<PieceColor, { file: number; rank: number }[]> = { w: [], b: [] };
  const nonKingPieces: Record<PieceColor, { file: number; rank: number; type: PieceSymbol }[]> = { w: [], b: [] };
  const centerPieces: Record<PieceColor, number> = { w: 0, b: 0 };
  const extendedCenterPieces: Record<PieceColor, number> = { w: 0, b: 0 };
  const spaceCount: Record<PieceColor, number> = { w: 0, b: 0 };
  const enemyInOurHalf: Record<PieceColor, number> = { w: 0, b: 0 };
  const developedMinors: Record<PieceColor, number> = { w: 0, b: 0 };
  const rooksOnSeventh: Record<PieceColor, number> = { w: 0, b: 0 };
  const doubledRooksOnFile: Record<PieceColor, number> = { w: 0, b: 0 };

  for (let r = 0; r < 8; r++) {
    const rankNum = 8 - r;
    const row = board[r];
    for (let f = 0; f < 8; f++) {
      const sqObj = row[f];
      if (!sqObj) continue;
      const c = sqObj.color;
      const opp: PieceColor = c === 'w' ? 'b' : 'w';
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
      if (t === 'r') {
        rooks[c].push({ file: f, rank: rankNum });
        rookCountsByFile[c][f]++;
        if ((c === 'w' && rankNum === 7) || (c === 'b' && rankNum === 2)) {
          rooksOnSeventh[c]++;
        }
      }
      if (t === 'n') knights[c].push({ file: f, rank: rankNum });

      if (CENTER_SQ.has(sqName)) centerPieces[c] += t === 'p' ? 1.2 : 1;
      else if (EXTENDED_CENTER_SQ.has(sqName)) extendedCenterPieces[c] += t === 'p' ? 0.5 : 0.7;

      // Space & opponent encroachment tracking
      if (t !== 'k') {
        const inEnemyHalf = c === 'w' ? rankNum >= 5 : rankNum <= 4;
        if (inEnemyHalf) {
          spaceCount[c] += t === 'p' ? 1.1 : 0.8;
          enemyInOurHalf[opp] += t === 'p' ? 0.7 : 1.0;
        }
      }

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
      if (rookCountsByFile[c][f] >= 2 && myFiles[f] === 0) {
        doubledRooksOnFile[c]++;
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

    // Knight outpost: enemy pawns cannot attack square, supported by own pawn on 4th-6th rank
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
    rooksOnSeventh,
    doubledRooksOnFile,
    rooksBehindPassed,
    outposts,
    centerPieces,
    extendedCenterPieces,
    spaceCount,
    enemyInOurHalf,
    developedMinors,
    kingShelter,
    enemyPiecesNearKing,
    isEndgame,
    isOpening,
    phase,
  };
}

interface TacticalMotifSummary {
  hasFork: boolean;
  hasPinOrSkewer: boolean;
  hasDiscoveredThreat: boolean;
  attacksQueenOrRook: boolean;
}

const SLIDER_DIRS: Record<'b' | 'r' | 'q', [number, number][]> = {
  b: [
    [1, 1],
    [1, -1],
    [-1, 1],
    [-1, -1],
  ],
  r: [
    [1, 0],
    [-1, 0],
    [0, 1],
    [0, -1],
  ],
  q: [
    [1, 1],
    [1, -1],
    [-1, 1],
    [-1, -1],
    [1, 0],
    [-1, 0],
    [0, 1],
    [0, -1],
  ],
};

function squareFromCoord(f: number, r1to8: number): Square | null {
  if (f < 0 || f > 7 || r1to8 < 1 || r1to8 > 8) return null;
  return `${String.fromCharCode(97 + f)}${r1to8}` as Square;
}

/**
 * Genuine geometry scanner on the resulting board after a candidate move.
 * Detects forks, slider pins/skewers, and discovered slider attacks onto high-value enemy pieces.
 */
function detectTacticalMotifs(
  chessAfter: Chess,
  mover: PieceColor,
  fromSq: Square,
  toSq: Square,
  movedPiece: PieceSymbol
): TacticalMotifSummary {
  const opp: PieceColor = mover === 'w' ? 'b' : 'w';
  const board = chessAfter.board();
  const toF = fileIndexOf(toSq[0]);
  const toR = parseInt(toSq[1], 10);
  const fromF = fileIndexOf(fromSq[0]);
  const fromR = parseInt(fromSq[1], 10);

  // 1. Collect targets attacked by the moved piece on toSq
  const attackedSquares = getPseudoAttacksFrom(board, toF, toR, movedPiece, mover);
  let valuableTargets = 0;
  let attacksQueenOrRook = false;
  for (const sq of attackedSquares) {
    const tf = fileIndexOf(sq[0]);
    const tr = 8 - parseInt(sq[1], 10);
    const target = board[tr]?.[tf];
    if (!target || target.color !== opp) continue;
    const isValuable =
      target.type === 'k' ||
      target.type === 'q' ||
      target.type === 'r' ||
      PIECE_VAL_CP[target.type] > PIECE_VAL_CP[movedPiece] ||
      !chessAfter.isAttacked(sq, opp);
    if (isValuable && target.type !== 'p') {
      valuableTargets++;
    }
    if (target.type === 'q' || target.type === 'r') {
      attacksQueenOrRook = true;
    }
  }
  const hasFork = valuableTargets >= 2;

  // 2. Pin / Skewer detection from moved slider (b, r, q)
  let hasPinOrSkewer = false;
  if (movedPiece === 'b' || movedPiece === 'r' || movedPiece === 'q') {
    for (const [df, dr] of SLIDER_DIRS[movedPiece]) {
      let f = toF + df;
      let r = toR + dr;
      let firstPiece: { type: PieceSymbol; color: PieceColor } | null = null;
      while (f >= 0 && f <= 7 && r >= 1 && r <= 8) {
        const occ = board[8 - r]?.[f];
        if (occ) {
          if (!firstPiece) {
            if (occ.color !== opp) break;
            firstPiece = occ;
          } else {
            if (
              occ.color === opp &&
              (occ.type === 'k' ||
                occ.type === 'q' ||
                (firstPiece.type !== 'p' && PIECE_VAL_CP[occ.type] > PIECE_VAL_CP[firstPiece.type]))
            ) {
              hasPinOrSkewer = true;
            }
            break;
          }
        }
        f += df;
        r += dr;
      }
      if (hasPinOrSkewer) break;
    }
  }

  // 3. Discovered attack / check: scan rays passing through vacated fromSq for an allied b/r/q behind it
  let hasDiscoveredThreat = false;
  const allDirs: [number, number][] = SLIDER_DIRS.q;
  for (const [df, dr] of allDirs) {
    // Look backward along (-df, -dr) from fromSq to see if an allied matching slider sits behind
    let bf = fromF - df;
    let br = fromR - dr;
    let alliedSlider: PieceSymbol | null = null;
    while (bf >= 0 && bf <= 7 && br >= 1 && br <= 8) {
      const occ = board[8 - br]?.[bf];
      if (occ) {
        if (occ.color === mover && (occ.type === 'q' || (occ.type === 'r' && (df === 0 || dr === 0)) || (occ.type === 'b' && df !== 0 && dr !== 0))) {
          alliedSlider = occ.type;
        }
        break;
      }
      bf -= df;
      br -= dr;
    }
    if (!alliedSlider) continue;

    // Look forward along (df, dr) from fromSq to see if enemy K/Q/R sits on opened ray
    let ff = fromF + df;
    let fr = fromR + dr;
    while (ff >= 0 && ff <= 7 && fr >= 1 && fr <= 8) {
      const occ = board[8 - fr]?.[ff];
      if (occ) {
        if (occ.color === opp && (occ.type === 'k' || occ.type === 'q' || occ.type === 'r')) {
          hasDiscoveredThreat = true;
        }
        break;
      }
      ff += df;
      fr += dr;
    }
    if (hasDiscoveredThreat) break;
  }

  return { hasFork, hasPinOrSkewer, hasDiscoveredThreat, attacksQueenOrRook };
}

function getPseudoAttacksFrom(
  board: ReturnType<Chess['board']>,
  f: number,
  r: number,
  piece: PieceSymbol,
  color: PieceColor
): Square[] {
  const out: Square[] = [];
  if (piece === 'p') {
    const dir = color === 'w' ? 1 : -1;
    for (const df of [-1, 1]) {
      const sq = squareFromCoord(f + df, r + dir);
      if (sq) out.push(sq);
    }
    return out;
  }
  if (piece === 'n') {
    const jumps = [
      [1, 2],
      [2, 1],
      [-1, 2],
      [-2, 1],
      [1, -2],
      [2, -1],
      [-1, -2],
      [-2, -1],
    ];
    for (const [df, dr] of jumps) {
      const sq = squareFromCoord(f + df, r + dr);
      if (sq) out.push(sq);
    }
    return out;
  }
  if (piece === 'k') {
    for (let df = -1; df <= 1; df++) {
      for (let dr = -1; dr <= 1; dr++) {
        if (df === 0 && dr === 0) continue;
        const sq = squareFromCoord(f + df, r + dr);
        if (sq) out.push(sq);
      }
    }
    return out;
  }
  const dirs = SLIDER_DIRS[piece];
  for (const [df, dr] of dirs) {
    let nf = f + df;
    let nr = r + dr;
    while (nf >= 0 && nf <= 7 && nr >= 1 && nr <= 8) {
      const sq = squareFromCoord(nf, nr);
      if (sq) out.push(sq);
      if (board[8 - nr]?.[nf]) break;
      nf += df;
      nr += dr;
    }
  }
  return out;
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

interface ScoredCandidate {
  line: EngineLine;
  composite: number;
  reason: string;
  dropCp: number;
}

function getAnalysisModeTolerance(style: BotPlayingStyle, elo: number): number {
  const effectiveElo = elo <= 0 ? 3200 : elo;
  const eloCfg = eloToStockfishConfig(effectiveElo);
  const styleWindow =
    style === 'universal'
      ? 14
      : style === 'solid'
        ? 30
        : style === 'endgame_specialist'
          ? 34
          : style === 'defensive' || style === 'positional' || style === 'strategic'
            ? 46
            : style === 'creative'
              ? 70
              : 55;
  return effectiveElo >= 3000 ? styleWindow : Math.max(styleWindow, eloCfg.cpTolerance);
}

function evaluateStyledCandidates(params: {
  fen: string;
  candidates: EngineLine[];
  style: BotPlayingStyle;
  elo: number;
  recentFens?: string[];
  ply?: number;
  analysisMode?: boolean;
}): {
  sorted: EngineLine[];
  scored: ScoredCandidate[];
  forcedLine?: EngineLine;
  forcedReason?: string;
} {
  const { fen, candidates, style, elo, recentFens = [], ply = 0, analysisMode = false } = params;
  const sorted = [...candidates].sort((a, b) => a.multipv - b.multipv);
  const top = sorted[0];
  if (!top) {
    return { sorted: [], scored: [] };
  }

  let chess: Chess;
  try {
    chess = new Chess(fen);
  } catch {
    return { sorted, scored: [], forcedLine: top, forcedReason: 'Top Stockfish line' };
  }

  const sideToMove: PieceColor = chess.turn();
  const opp: PieceColor = sideToMove === 'w' ? 'b' : 'w';
  const effectiveElo = elo <= 0 ? 3200 : elo;
  const eloCfg = eloToStockfishConfig(effectiveElo);

  // Never miss a forced winning mate at any style or rating
  if (top.scoreType === 'mate') {
    const topMateMover = sideToMove === 'w' ? top.scoreWhite : -top.scoreWhite;
    if (topMateMover > 0) {
      return { sorted, scored: [], forcedLine: top, forcedReason: `Forced mate in ${topMateMover}` };
    }
  }
  for (const cand of sorted) {
    if (cand.scoreType === 'mate') {
      const mMover = sideToMove === 'w' ? cand.scoreWhite : -cand.scoreWhite;
      if (mMover > 0) {
        return { sorted, scored: [], forcedLine: cand, forcedReason: `Forced mate in ${mMover}` };
      }
    }
  }

  if (sorted.length === 1) {
    return { sorted, scored: [], forcedLine: top, forcedReason: 'Top Stockfish line' };
  }

  const before = extractBoardMetrics(chess);
  const topScoreMover = sideToMove === 'w' ? top.scoreWhite : -top.scoreWhite;
  const second = sorted[1];
  const secondScoreMover = second
    ? second.scoreType === 'mate'
      ? (sideToMove === 'w' ? second.scoreWhite : -second.scoreWhite) > 0
        ? 10000
        : -10000
      : sideToMove === 'w'
        ? second.scoreWhite
        : -second.scoreWhite
    : topScoreMover;

  // Adaptive Precision Guardrail: when position has a critical / only move (drop >= 95cp),
  // high/club engines adapt regardless of style instead of recommending a serious drop.
  if (effectiveElo >= 1450 && topScoreMover - secondScoreMover >= 95) {
    return {
      sorted,
      scored: [],
      forcedLine: top,
      forcedReason:
        topScoreMover < -100
          ? 'Critical defensive precision demanded'
          : 'Position demands only strong move',
    };
  }

  const oppSideCastled = isOppositeSideCastled(before);
  const materialDiffBefore = before.materialCp[sideToMove] - before.materialCp[opp];
  const recentFenKeys = new Set(recentFens.slice(-8).map((f) => f.split(' ').slice(0, 4).join(' ')));
  const beforeMobility = chess.moves().length;
  const oppWeakBefore = before.isolatedPawns[opp] + before.doubledPawns[opp];
  const underHeavyPressure = before.enemyPiecesNearKing[sideToMove] >= 4.5 || topScoreMover <= -150;

  // Base tolerance strictly controlled by Elo & personality risk appetite
  const styleExtra =
    style === 'creative'
      ? 20
      : style === 'aggressive' || style === 'counterattacking'
        ? 14
        : style === 'solid' || style === 'universal'
          ? 0
          : 10;
  const toleranceCp = analysisMode
    ? getAnalysisModeTolerance(style, effectiveElo)
    : style === 'universal' && effectiveElo >= 2800
      ? Math.min(14, eloCfg.cpTolerance)
      : style === 'solid' && effectiveElo >= 2200
        ? Math.min(28, eloCfg.cpTolerance)
        : Math.min(230, eloCfg.cpTolerance + styleExtra);

  const scoredCandidates: ScoredCandidate[] = [];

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
    const motifs = detectTacticalMotifs(chess, sideToMove, from, to, move.piece);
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
    const isSpeculativeSac = isSacrificeCandidate && scoreMover >= -105 && dropCp <= 65;

    const centerDelta =
      (after.centerPieces[sideToMove] + after.extendedCenterPieces[sideToMove] * 0.5) -
      (before.centerPieces[sideToMove] + before.extendedCenterPieces[sideToMove] * 0.5);
    const spaceDelta = after.spaceCount[sideToMove] - before.spaceCount[sideToMove];
    const outpostDelta = after.outposts[sideToMove] - before.outposts[sideToMove];
    const openFileDelta =
      (after.openFilesWithRook[sideToMove] + after.semiOpenFilesWithRook[sideToMove] * 0.5) -
      (before.openFilesWithRook[sideToMove] + before.semiOpenFilesWithRook[sideToMove] * 0.5);
    const rook7thDelta = after.rooksOnSeventh[sideToMove] - before.rooksOnSeventh[sideToMove];
    const doubledRookDelta = after.doubledRooksOnFile[sideToMove] - before.doubledRooksOnFile[sideToMove];
    const passedDelta = after.passedPawns[sideToMove].length - before.passedPawns[sideToMove].length;
    const rookBehindDelta = after.rooksBehindPassed[sideToMove] - before.rooksBehindPassed[sideToMove];
    const structDelta =
      (before.doubledPawns[sideToMove] - after.doubledPawns[sideToMove]) +
      (before.isolatedPawns[sideToMove] - after.isolatedPawns[sideToMove]);
    const oppWeakAfter = after.isolatedPawns[opp] + after.doubledPawns[opp];
    const oppWeakCreatedDelta = oppWeakAfter - oppWeakBefore;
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
    const queensTraded =
      before.queensCount.w + before.queensCount.b > after.queensCount.w + after.queensCount.b;
    const entersEndgame = !before.isEndgame && after.isEndgame;
    const toRank = parseInt(to[1], 10);
    const isForwardToEnemyHalf = sideToMove === 'w' ? toRank >= 5 : toRank <= 4;
    const isCenterBreak =
      move.piece === 'p' &&
      ['c', 'd', 'e', 'f'].includes(to[0]) &&
      (isCapture ||
        toRank === 4 ||
        toRank === 5 ||
        after.centerPieces[sideToMove] > before.centerPieces[sideToMove]);

    let bonus = 0;
    let reason = 'Top Stockfish line';

    // Universal chess quality guards across all personalities
    if (before.isOpening && ply < 12 && move.piece === 'q' && !isCapture && !givesCheck && dropCp > 8) {
      bonus -= 22;
    }
    if (givesCheck && !isCapture && oppChecksAfter === 0 && dropCp > 18) {
      bonus -= 14;
    }
    // Aggressive/Tactical/Creative/Counterattacking resist passive repetition unless trailing
    const repFloor =
      style === 'aggressive' || style === 'tactical' || style === 'creative' || style === 'counterattacking'
        ? -75
        : -35;
    if (recentFenKeys.has(afterFenKey) && scoreMover > repFloor) {
      bonus -= 38;
    }
    if (isCastle) {
      const castleWeight =
        style === 'defensive' || style === 'solid'
          ? 24
          : style === 'positional' || style === 'strategic'
            ? 15
            : style === 'universal'
              ? 12
              : 5;
      bonus += before.isOpening ? castleWeight : Math.round(castleWeight * 0.6);
      reason = 'Secures king safety and connects rooks';
    }
    if (materialDiffBefore >= 200 && totalMaterialDropped >= 250 && dropCp <= 35) {
      bonus += style === 'defensive' || style === 'solid' || style === 'endgame_specialist' ? 24 : 14;
      reason = 'Simplifies into winning position';
    }
    if (before.isEndgame) {
      bonus += myKingCenterDelta * 9 + passedDelta * 22 + rookBehindDelta * 18;
      if (move.piece === 'p' && after.passedPawns[sideToMove].some((p) => p.file === fileIndexOf(to[0]))) {
        bonus += 16;
        reason = 'Advances passed pawn in endgame';
      } else if (myKingCenterDelta > 0.5) {
        reason = 'Centralizes king for endgame';
      }
    }

    const toFile = fileIndexOf(to[0]);
    const oppKingFile = before.kingSquare[opp]?.file ?? -9;
    const isPawnStorm =
      oppSideCastled && move.piece === 'p' && Math.abs(toFile - oppKingFile) <= 2 && !before.isEndgame;

    const acc = eloCfg.positionalAccuracy;

    switch (style) {
      case 'universal': {
        bonus += (devDelta * 4 + centerDelta * 3 + openFileDelta * 4 + spaceDelta * 2) * acc;
        if (isSoundSac && line.multipv === 1) reason = 'Sound tactical sacrifice';
        else if (outpostDelta > 0) reason = 'Establishes active outpost';
        break;
      }

      case 'aggressive': {
        // Adapts if own king is under immediate crisis, otherwise presses the attack relentlessly
        const attackScale = underHeavyPressure ? 0.45 : 1.0;
        bonus +=
          ((kingAttackDelta * 22 +
            (givesCheck ? 20 : 0) +
            (isPawnStorm ? 28 : 0) +
            openFileDelta * 12 +
            devDelta * 8 +
            (isCapture ? 8 : 0) +
            (isForwardToEnemyHalf ? 9 : 0)) *
            attackScale -
            (underHeavyPressure ? myDangerDelta * 18 : myDangerDelta > 1.8 ? 8 : 0)) *
          acc;
        if (queensTraded && !before.isEndgame && materialDiffBefore < 150 && scoreMover < 120 && !isSoundSac) {
          bonus -= 26;
        }
        if (isSoundSac) {
          bonus += 38;
          reason = 'Attacking sacrifice for initiative';
        } else if (isSpeculativeSac && !underHeavyPressure && elo < 2500) {
          bonus += 18;
          reason = 'Dynamic attacking sacrifice';
        } else if (isPawnStorm) {
          reason = 'Opposite-side castling pawn storm';
        } else if (kingAttackDelta >= 1) {
          reason = 'Increases pressure on enemy king';
        } else if (givesCheck) {
          reason = 'Forcing attacking check';
        }
        break;
      }

      case 'defensive': {
        bonus +=
          (shelterDelta * 20 -
            myDangerDelta * 20 -
            oppMobilityAfter * 1.25 -
            oppChecksAfter * 10 +
            structDelta * 12 +
            (isCastle ? 20 : 0) +
            (totalMaterialDropped >= 250 && materialDiffBefore >= -20 ? 18 : 0)) *
          acc;
        if (isSacrificeCandidate && !isSoundSac) bonus -= 22;
        if (myDangerDelta < -0.5) reason = 'Defuses opponent threats';
        else if (shelterDelta > 0) reason = 'Reinforces king safety';
        else if (oppMobilityAfter <= beforeMobility - 6) reason = 'Neutralizes counterplay';
        else if (totalMaterialDropped >= 250) reason = 'Simplifies dangerous attackers';
        break;
      }

      case 'positional': {
        bonus +=
          (centerDelta * 12 +
            spaceDelta * 8 +
            outpostDelta * 28 +
            openFileDelta * 14 +
            structDelta * 14 +
            bishopPairBonus * 9 +
            devDelta * 10 +
            passedDelta * 18 +
            rookBehindDelta * 15 -
            oppMobilityAfter * 0.45 +
            shelterDelta * 5) *
          acc;
        if (isQuiet && dropCp <= 30) bonus += 9;
        if (outpostDelta > 0) reason = 'Secures strong knight outpost';
        else if (openFileDelta > 0.4) reason = 'Claims open file';
        else if (structDelta > 0) reason = 'Improves pawn structure';
        else if (spaceDelta >= 0.8 || centerDelta >= 0.7) reason = 'Gains space and central control';
        else if (isSoundSac) {
          bonus += 15;
          reason = 'Positional sacrifice for compensation';
        }
        break;
      }

      case 'tactical': {
        bonus +=
          ((motifs.hasFork ? 36 : 0) +
            (motifs.hasPinOrSkewer ? 30 : 0) +
            (motifs.hasDiscoveredThreat ? 32 : 0) +
            (motifs.attacksQueenOrRook ? 14 : 0) +
            (givesCheck ? 24 : 0) +
            (isCapture ? 18 : 0) +
            kingAttackDelta * 10 +
            (oppChecksAfter === 0 ? 5 : -8) +
            (move.promotion ? 32 : 0)) *
          acc;
        if (isSoundSac) {
          bonus += 40;
          reason = 'Sound tactical sacrifice';
        } else if (motifs.hasFork) {
          reason = 'Sets up tactical fork';
        } else if (motifs.hasDiscoveredThreat) {
          reason = 'Opens discovered attack motif';
        } else if (motifs.hasPinOrSkewer) {
          reason = 'Creates tactical pin or skewer';
        } else if (isCapture && givesCheck) {
          reason = 'Forcing capture with check';
        } else if (givesCheck) {
          reason = 'Forcing tactical check';
        }
        break;
      }

      case 'creative': {
        const nonTopNovelty = line.multipv >= 2 && dropCp <= Math.min(50, toleranceCp) ? 22 : 0;
        const flankActivity = !CENTER_SQ.has(to) && !isCapture && devDelta >= 0 ? 9 : 0;
        bonus +=
          (nonTopNovelty +
            flankActivity +
            outpostDelta * 16 +
            passedDelta * 20 +
            bishopPairBonus * 14 +
            kingAttackDelta * 10 +
            (isQuiet ? 9 : 0)) *
          acc;
        if (queensTraded && !before.isEndgame && materialDiffBefore < 150 && scoreMover < 120 && !isSoundSac) {
          bonus -= 14;
        }
        if (isSoundSac) {
          bonus += 32;
          reason = 'Creative sound sacrifice';
        } else if (nonTopNovelty > 0) {
          reason = 'Dynamic, unexpected alternative';
        } else if (flankActivity > 0 && isQuiet) {
          reason = 'Creative quiet imbalance';
        }
        break;
      }

      case 'strategic': {
        // Long-term plan builder: creates opponent weaknesses, aligns rooks, controls key squares
        bonus +=
          (oppWeakCreatedDelta * 24 +
            openFileDelta * 16 +
            rook7thDelta * 22 +
            doubledRookDelta * 18 +
            outpostDelta * 20 +
            structDelta * 12 +
            centerDelta * 10 +
            spaceDelta * 7 -
            oppMobilityAfter * 0.75 +
            (isQuiet && dropCp <= 28 ? 8 : 0)) *
          acc;
        if (oppWeakCreatedDelta > 0) reason = 'Creates long-term pawn weakness';
        else if (rook7thDelta > 0 || doubledRookDelta > 0) reason = 'Coordinates rooks on key file/7th';
        else if (outpostDelta > 0) reason = 'Anchors strategic outpost';
        else if (oppMobilityAfter <= beforeMobility - 5) reason = 'Restricts opponent plan';
        break;
      }

      case 'counterattacking': {
        // Welcomes controlled tension and lashes out with central breaks or sharp counter-threats
        const underTension = before.enemyInOurHalf[sideToMove] >= 1.5 || underHeavyPressure;
        const counterThreat =
          motifs.hasFork || motifs.hasPinOrSkewer || motifs.attacksQueenOrRook || kingAttackDelta > 0.8 || givesCheck;
        bonus +=
          ((isCenterBreak ? (underTension ? 28 : 16) : 0) +
            (isForwardToEnemyHalf && !isCapture ? 11 : 0) +
            (counterThreat ? (underTension ? 26 : 14) : 0) +
            kingAttackDelta * 12 +
            (oppMobilityAfter <= beforeMobility - 4 ? 10 : 0) -
            (totalMaterialDropped >= 400 && materialDiffBefore <= 0 ? 18 : 0) -
            (myDangerDelta > 2.2 ? 14 : 0)) *
          acc;
        if (isSoundSac && underTension) {
          bonus += 32;
          reason = 'Counterattacking sacrifice turns the tables';
        } else if (isCenterBreak) {
          reason = 'Strikes back with timely central break';
        } else if (counterThreat) {
          reason = 'Launches active counterplay';
        }
        break;
      }

      case 'endgame_specialist': {
        // Steers willingly into simplified endgames even from equality, then plays surgical technique
        const wantsSimplification = (queensTraded || entersEndgame) && scoreMover >= -20 && dropCp <= 30;
        bonus +=
          ((wantsSimplification ? 34 : 0) +
            (before.isEndgame
              ? myKingCenterDelta * 18 +
                passedDelta * 28 +
                rookBehindDelta * 24 +
                structDelta * 16 +
                oppWeakCreatedDelta * 14
              : totalMaterialDropped >= 200 && scoreMover >= -15
                ? 14
                : 0) +
            (before.isEndgame && myDangerDelta <= 0 ? 8 : 0)) *
          acc;
        if (wantsSimplification) reason = 'Transitions smoothly into favorable endgame';
        else if (passedDelta > 0 || (before.isEndgame && move.piece === 'p')) reason = 'Pushes endgame passed pawn';
        else if (before.isEndgame && myKingCenterDelta > 0.5) reason = 'Activates king with endgame precision';
        else if (rookBehindDelta > 0) reason = 'Places rook behind passed pawn';
        break;
      }

      case 'solid': {
        // Low-risk reliability: clean structure, castled king, avoids speculative sacrifices & sharp chaos
        bonus +=
          (structDelta * 18 +
            shelterDelta * 14 -
            myDangerDelta * 16 +
            (isCastle ? 22 : 0) +
            devDelta * 9 +
            centerDelta * 8 -
            oppChecksAfter * 8 +
            (totalMaterialDropped >= 250 && materialDiffBefore >= -15 && dropCp <= 25 ? 14 : 0)) *
          acc;
        if (isSacrificeCandidate && !isSoundSac) bonus -= 34;
        if (structDelta < 0 && dropCp > 8) bonus -= 18;
        if (isCastle) reason = 'Solid castling and king safety';
        else if (structDelta > 0) reason = 'Maintains rock-solid pawn structure';
        else if (totalMaterialDropped >= 250) reason = 'Keeps position clean and low-risk';
        else if (isQuiet) reason = 'Sound, dependable positional move';
        break;
      }
    }

    // Penalize dropping centipawns so quality always stays grounded in real Stockfish evaluation
    const scorePenaltyWeight =
      style === 'universal' || style === 'solid'
        ? 1.25
        : effectiveElo >= 2600 && !analysisMode
          ? 1.0
          : effectiveElo >= 1800
            ? 0.85
            : 0.65;
    const composite = scoreMover - dropCp * (scorePenaltyWeight - 1) + bonus;
    scoredCandidates.push({ line, composite, reason, dropCp });
  }

  return { sorted, scored: scoredCandidates };
}

/**
 * Ranks live Stockfish MultiPV lines according to the user's chosen Analyze Engine mode
 * (Universal, Aggressive, Defensive, Positional, Tactical, Creative, Strategic,
 * Counterattacking, Endgame Specialist, Solid) deterministically while keeping
 * genuine Stockfish evaluations intact and obeying critical only-move precision.
 */
export function rankAnalysisLinesByStyle(params: {
  fen: string;
  candidates: EngineLine[];
  style: BotPlayingStyle;
  elo?: number;
  ply?: number;
}): { lines: EngineLine[]; topReasoning: string } {
  const { fen, candidates, style, elo = 0, ply = 0 } = params;
  if (candidates.length === 0) {
    return { lines: [], topReasoning: 'Ready' };
  }

  const effectiveElo = elo <= 0 ? 3200 : elo;
  const sortedRaw = [...candidates].sort((a, b) => a.multipv - b.multipv);

  if (style === 'universal' && effectiveElo >= 2800) {
    return {
      lines: sortedRaw.map((l, idx) => ({
        ...l,
        multipv: idx + 1,
        styleNote: idx === 0 ? 'Balanced Stockfish' : undefined,
      })),
      topReasoning: 'Balanced Stockfish evaluation',
    };
  }

  const { sorted, scored, forcedLine, forcedReason } = evaluateStyledCandidates({
    fen,
    candidates: sortedRaw,
    style,
    elo: effectiveElo,
    ply,
    analysisMode: true,
  });

  if (forcedLine) {
    const rest = sorted.filter((l) => l.bestMoveUci !== forcedLine.bestMoveUci);
    const reordered = [forcedLine, ...rest].map((l, idx) => ({
      ...l,
      multipv: idx + 1,
      styleNote: idx === 0 ? forcedReason ?? 'Critical precision' : undefined,
    }));
    return { lines: reordered, topReasoning: forcedReason ?? 'Top Stockfish line' };
  }

  if (scored.length === 0) {
    return {
      lines: sorted.map((l, idx) => ({ ...l, multipv: idx + 1 })),
      topReasoning: 'Top Stockfish line',
    };
  }

  const rankedScored = [...scored].sort((a, b) => b.composite - a.composite);
  const usedUcis = new Set(rankedScored.map((s) => s.line.bestMoveUci));
  const tail = sorted.filter((l) => !usedUcis.has(l.bestMoveUci));

  const lines: EngineLine[] = [
    ...rankedScored.map((s, idx) => ({
      ...s.line,
      multipv: idx + 1,
      styleNote: s.reason !== 'Top Stockfish line' ? s.reason : idx === 0 ? getBotStyleMeta(style).label : undefined,
    })),
    ...tail.map((l, idx) => ({
      ...l,
      multipv: rankedScored.length + idx + 1,
    })),
  ];

  return {
    lines,
    topReasoning: rankedScored[0]?.reason ?? 'Top Stockfish line',
  };
}

/**
 * Selects a real, legal move from Stockfish MultiPV candidates using the chosen
 * playing personality (all 10 distinct styles), real tactical & positional evaluation,
 * situational adaptation when the position demands precision, and calibrated Elo accuracy.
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

  const { sorted, scored, forcedLine, forcedReason } = evaluateStyledCandidates({
    fen,
    candidates,
    style,
    elo,
    recentFens,
    ply,
    analysisMode: false,
  });

  if (forcedLine) {
    return { line: forcedLine, reasoning: forcedReason ?? 'Top Stockfish line' };
  }

  if (scored.length === 0) {
    return { line: sorted[0], reasoning: 'Top Stockfish line' };
  }

  const scoredCandidates = [...scored].sort((a, b) => b.composite - a.composite);
  const eloCfg = eloToStockfishConfig(elo);

  // Realistic low/club Elo imperfection: controlled weighted pick strictly among scored candidates
  // inside toleranceCp (NEVER random weak/illegal blunders!)
  if (eloCfg.mistakeWeight > 0 && scoredCandidates.length >= 2 && Math.random() < eloCfg.mistakeWeight) {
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
