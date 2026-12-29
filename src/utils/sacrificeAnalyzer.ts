import { Chess, type Square } from 'chess.js';
import type { MoveRecord, PieceColor, PieceType, SacrificeAnalysis, SacrificeType, SacrificeVerdict } from '../types/chess';
import { PIECE_VALUES_CP } from './chessHelpers';

const FILES = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'];

function countMobility(chess: Chess, color: PieceColor): number {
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

function countKingExposure(chess: Chess, color: PieceColor): number {
  const kings = chess.findPiece({ type: 'k', color });
  if (kings.length === 0) return 0;
  const kSq = kings[0];
  const kf = FILES.indexOf(kSq[0]);
  const kr = parseInt(kSq[1], 10);
  const opp: PieceColor = color === 'w' ? 'b' : 'w';

  let exposure = 0;
  // Missing pawn shield in front of king
  const shieldRank = color === 'w' ? kr + 1 : kr - 1;
  if (shieldRank >= 1 && shieldRank <= 8) {
    for (let df = -1; df <= 1; df++) {
      const f = kf + df;
      if (f < 0 || f > 7) continue;
      const sq = `${FILES[f]}${shieldRank}` as Square;
      const p = chess.get(sq);
      if (!p || p.type !== 'p' || p.color !== color) {
        exposure += 1;
      }
    }
  }

  // Squares around king attacked by opponent
  for (let df = -1; df <= 1; df++) {
    for (let dr = -1; dr <= 1; dr++) {
      if (df === 0 && dr === 0) continue;
      const f = kf + df;
      const r = kr + dr;
      if (f < 0 || f > 7 || r < 1 || r > 8) continue;
      const sq = `${FILES[f]}${r}` as Square;
      if (chess.isAttacked(sq, opp)) exposure += 0.6;
    }
  }

  return Math.round(exposure * 10) / 10;
}

function countDevelopedMinorPieces(chess: Chess, color: PieceColor): number {
  const backRank = color === 'w' ? '1' : '8';
  let dev = 0;
  const board = chess.board();
  for (const row of board) {
    for (const cell of row) {
      if (!cell || cell.color !== color) continue;
      if ((cell.type === 'n' || cell.type === 'b') && cell.square[1] !== backRank) {
        dev += 1;
      }
    }
  }
  return dev;
}

function hasNewPassedPawn(before: Chess, after: Chess, color: PieceColor): boolean {
  const countPassed = (c: Chess): number => {
    const opp: PieceColor = color === 'w' ? 'b' : 'w';
    const board = c.board();
    const myPawns: { f: number; r: number }[] = [];
    const oppPawns: { f: number; r: number }[] = [];
    for (const row of board) {
      for (const cell of row) {
        if (!cell || cell.type !== 'p') continue;
        const f = FILES.indexOf(cell.square[0]);
        const r = parseInt(cell.square[1], 10);
        if (cell.color === color) myPawns.push({ f, r });
        else oppPawns.push({ f, r });
      }
    }
    let passed = 0;
    for (const mp of myPawns) {
      const blocked = oppPawns.some((op) => {
        if (Math.abs(op.f - mp.f) > 1) return false;
        return color === 'w' ? op.r > mp.r : op.r < mp.r;
      });
      if (!blocked && ((color === 'w' && mp.r >= 5) || (color === 'b' && mp.r <= 4))) {
        passed += 1;
      }
    }
    return passed;
  };
  return countPassed(after) > countPassed(before);
}

/**
 * Finds the lowest-value piece attacking a target square (used to verify if a sacrifice can be profitably captured)
 */
function lowestAttackerValue(chess: Chess, targetSq: string, attackerColor: PieceColor): number | null {
  if (!chess.isAttacked(targetSq as Square, attackerColor)) return null;
  const parts = chess.fen().split(' ');
  parts[1] = attackerColor;
  parts[3] = '-';
  try {
    const tmp = new Chess();
    tmp.load(parts.join(' '), { skipValidation: true });
    const captures = tmp.moves({ verbose: true }).filter((m) => m.to === targetSq);
    if (captures.length === 0) return null;
    let minVal = 9999;
    for (const m of captures) {
      const v = m.piece === 'k' ? 10000 : PIECE_VALUES_CP[m.piece];
      if (v < minVal) minVal = v;
    }
    return minVal;
  } catch {
    return null;
  }
}

function getSquareDistance(sq1: string, sq2: string): number {
  return Math.max(
    Math.abs(FILES.indexOf(sq1[0]) - FILES.indexOf(sq2[0])),
    Math.abs(parseInt(sq1[1], 10) - parseInt(sq2[1], 10))
  );
}

export function analyzeSacrifice(params: {
  move: MoveRecord;
  evalBeforeCp: number;
  evalAfterCp: number;
  winProbLoss: number;
  pvSan?: string[];
  isForced?: boolean;
}): SacrificeAnalysis {
  const { move, evalBeforeCp, evalAfterCp, winProbLoss, pvSan = [], isForced = false } = params;
  const empty: SacrificeAnalysis = {
    isSacrifice: false,
    materialLostCp: 0,
    types: [],
    verdict: 'unsound',
    title: 'No Sacrifice',
    compensationFactors: [],
    metrics: {
      kingExposureDelta: 0,
      activityDelta: 0,
      developmentDelta: 0,
      passedPawnPotential: false,
      givesCheck: move.san.includes('+') || move.san.includes('#'),
      isTemporary: false,
      evalAfterCp: move.color === 'w' ? evalAfterCp : -evalAfterCp,
      winProbLoss,
    },
    explanation: '',
  };

  try {
    const before = new Chess(move.fenBefore);
    const after = new Chess(move.fenAfter);
    const movedPiece = before.get(move.from as Square);
    if (!movedPiece || movedPiece.type === 'k') return empty;

    const opp: PieceColor = move.color === 'w' ? 'b' : 'w';
    const movedVal = PIECE_VALUES_CP[movedPiece.type];
    const capturedVal = move.captured ? PIECE_VALUES_CP[move.captured] : 0;

    // 1. Check if moved piece landed on a square where opponent can capture it for material gain
    const oppLowestVal = lowestAttackerValue(after, move.to, opp);
    const defended = after.isAttacked(move.to as Square, move.color);
    const givesCheck = after.isCheck();

    let materialLostCp = 0;
    let isSac = false;

    if (oppLowestVal !== null) {
      if (!defended && movedVal > capturedVal) {
        // Hanging/offered piece
        materialLostCp = movedVal - capturedVal;
        isSac = true;
      } else if (oppLowestVal < movedVal) {
        // Lower-value attacker can take (exchange / piece / queen sac)
        materialLostCp = movedVal - capturedVal;
        isSac = true;
      } else if (movedPiece.type === 'p' && !defended && capturedVal === 0 && (move.to[1] === '4' || move.to[1] === '5' || move.to[1] === '6' || move.to[1] === '3')) {
        // Gambit pawn sacrifice
        materialLostCp = 100;
        isSac = true;
      }
    }

    // 2. Also detect "left hanging" / deflection / exchange sac where moving piece exposes another piece worth >= 300cp?
    // Keep strictly grounded: only flag primary offered piece to avoid false positives.
    if (!isSac || materialLostCp < 100) return empty;

    // Ignore trivial endgame pawn pushes when promotion is imminent unless actually lost
    if (movedPiece.type === 'p' && winProbLoss < 1.5 && pvSan.some((s) => s.includes('=Q'))) {
      // Still a temporary tactical pawn sac if captured
    }

    const oppKingSq = after.findPiece({ type: 'k', color: opp })[0];
    const distToOppKing = oppKingSq ? getSquareDistance(move.to, oppKingSq) : 8;

    const types: SacrificeType[] = [];
    if (movedPiece.type === 'p') types.push('pawn');
    else if (movedPiece.type === 'n') types.push('knight');
    else if (movedPiece.type === 'b') types.push('bishop');
    else if (movedPiece.type === 'r') {
      if (move.captured === 'n' || move.captured === 'b') types.push('exchange');
      else types.push('rook');
    } else if (movedPiece.type === 'q') types.push('queen');

    // Classic Greek Gift (Bxh7+ or Bxh2+)
    if (
      movedPiece.type === 'b' &&
      move.captured === 'p' &&
      givesCheck &&
      ((move.color === 'w' && move.to === 'h7') || (move.color === 'b' && move.to === 'h2'))
    ) {
      types.push('greek_gift');
    }

    const kingExposureBefore = countKingExposure(before, opp);
    const kingExposureAfter = countKingExposure(after, opp);
    const kingExposureDelta = Math.round((kingExposureAfter - kingExposureBefore) * 10) / 10;

    if (distToOppKing <= 2 && (givesCheck || kingExposureDelta >= 0.6)) {
      types.push('king_attack');
    }

    const activityDelta = countMobility(after, move.color) - countMobility(before, move.color);
    const developmentDelta = countDevelopedMinorPieces(after, move.color) - countDevelopedMinorPieces(before, move.color);
    const passedPawnPotential = hasNewPassedPawn(before, after, move.color);

    // Check if PV recovers material (temporary sacrifice)
    const pvHasCapture = pvSan.slice(1, 6).some((s) => s.includes('x') || s.includes('='));
    const isTemporary = pvHasCapture && (givesCheck || movedPiece.type !== 'p');
    if (isTemporary) types.push('temporary');

    // Deflection / clearance hints
    if (!move.captured && activityDelta >= 4 && !givesCheck) types.push('clearance');
    else if (move.captured && distToOppKing <= 3 && givesCheck) types.push('deflection');

    const moverEvalAfter = move.color === 'w' ? evalAfterCp : -evalAfterCp;
    const moverEvalBefore = move.color === 'w' ? evalBeforeCp : -evalBeforeCp;

    if (winProbLoss <= 4 && !givesCheck && !isTemporary && movedPiece.type !== 'q') {
      types.push('positional');
      if (passedPawnPotential || kingExposureDelta >= 0.8) types.push('long_term');
    }

    // Verdict based strictly on objective engine evaluation & win% loss
    let verdict: SacrificeVerdict = 'unsound';
    if (isForced) {
      verdict = 'forced';
    } else if (moverEvalAfter >= 220 && winProbLoss <= 4.5) {
      verdict = 'winning';
    } else if (winProbLoss <= 4.5 && moverEvalAfter >= -40) {
      verdict = 'sound';
    } else if (moverEvalBefore <= -180 && moverEvalAfter >= -80 && winProbLoss <= 5) {
      verdict = 'drawing_resource';
    } else if (winProbLoss <= 11 && moverEvalAfter >= -130) {
      verdict = 'speculative';
    } else {
      verdict = 'unsound';
    }

    const compensationFactors: string[] = [];
    if (givesCheck) compensationFactors.push('Forces immediate response with check');
    if (kingExposureDelta >= 0.6) compensationFactors.push(`Exposes opponent king (+${kingExposureDelta} shield/attack score)`);
    if (activityDelta >= 3) compensationFactors.push(`Boosts piece mobility (+${activityDelta} legal options)`);
    if (developmentDelta > 0) compensationFactors.push('Accelerates piece development & tempo');
    if (passedPawnPotential) compensationFactors.push('Creates dangerous passed pawn potential');
    if (isTemporary) compensationFactors.push('Tactical continuation recovers material or mates');
    if (moverEvalAfter >= 150 && compensationFactors.length === 0) {
      compensationFactors.push('Long-term positional bind and initiative confirmed by Stockfish');
    }
    if (verdict === 'unsound' && compensationFactors.length === 0) {
      compensationFactors.push('Insufficient tactical or positional compensation detected');
    }

    const mainLabel = types.includes('greek_gift')
      ? 'Greek Gift Sacrifice'
      : types.includes('exchange')
        ? 'Exchange Sacrifice'
        : types.includes('queen')
          ? 'Queen Sacrifice'
          : types.includes('rook')
            ? 'Rook Sacrifice'
            : types.includes('bishop')
              ? 'Bishop Sacrifice'
              : types.includes('knight')
                ? 'Knight Sacrifice'
                : 'Pawn Sacrifice';

    const verdictLabel: Record<SacrificeVerdict, string> = {
      winning: 'Winning',
      sound: 'Objectively Sound',
      speculative: 'Speculative',
      unsound: 'Unsound',
      forced: 'Forced',
      drawing_resource: 'Drawing Resource',
    };

    const explanation = `${move.san} offers ~${(materialLostCp / 100).toFixed(1)} pawns of material (${verdictLabel[verdict]}). ${
      compensationFactors.length > 0 ? compensationFactors.slice(0, 2).join('. ') + '.' : ''
    }`;

    return {
      isSacrifice: true,
      pieceType: movedPiece.type,
      capturedType: move.captured,
      materialLostCp,
      types,
      verdict,
      title: `${verdictLabel[verdict]} ${mainLabel}`,
      compensationFactors,
      metrics: {
        kingExposureDelta,
        activityDelta,
        developmentDelta,
        passedPawnPotential,
        givesCheck,
        isTemporary,
        evalAfterCp: moverEvalAfter,
        winProbLoss,
      },
      explanation,
    };
  } catch {
    return empty;
  }
}
