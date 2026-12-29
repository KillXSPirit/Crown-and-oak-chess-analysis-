import { Chess } from 'chess.js';
import { OPENINGS_CATALOG, detectCurrentOpening } from '../data/openings';
import type { MoveClassification, MoveRecord, RealMoveEval, SacrificeAnalysis } from '../types/chess';
import { detectGamePhase } from './chessHelpers';
import { analyzeSacrifice } from './sacrificeAnalyzer';
import { analyzePositionalProfile, detectTacticalMotifs } from './tacticalInsight';

export type { MoveClassification };

export interface ClassificationMeta {
  label: string;
  shortLabel: string;
  symbol: string;
  color: string;
  bgTint: string;
  description: string;
}

export const ALL_CLASSIFICATIONS: MoveClassification[] = [
  'book',
  'brilliant',
  'great',
  'best',
  'excellent',
  'strong_tactical',
  'good',
  'interesting',
  'only_move',
  'forced',
  'drawing_move',
  'game_changing',
  'neutral',
  'dubious',
  'inaccuracy',
  'mistake',
  'blunder',
  'missed_win',
  'missed_mate',
  'uncertain',
];

export interface ClassificationThresholds {
  bestCpLoss: number;
  bestWinLoss: number;
  excellentWinLoss: number;
  goodWinLoss: number;
  dubiousWinLoss: number;
  inaccuracyWinLoss: number;
  mistakeWinLoss: number;
  minTrustedDepth: number;
}

export const DEFAULT_CLASSIFICATION_THRESHOLDS: ClassificationThresholds = {
  bestCpLoss: 10,
  bestWinLoss: 1.0,
  excellentWinLoss: 2.8,
  goodWinLoss: 6.0,
  dubiousWinLoss: 8.5,
  inaccuracyWinLoss: 12.5,
  mistakeWinLoss: 22.0,
  minTrustedDepth: 6,
};

export const CLASSIFICATION_META: Record<MoveClassification, ClassificationMeta> = {
  book: {
    label: 'Book',
    shortLabel: 'Book',
    symbol: 'B',
    color: '#C89448',
    bgTint: 'rgba(200, 148, 72, 0.18)',
    description: 'Verified opening theory from the Crown & Oak database or transposition.',
  },
  brilliant: {
    label: 'Brilliant',
    shortLabel: 'Brilliant',
    symbol: '!!',
    color: '#22C5B8',
    bgTint: 'rgba(34, 197, 184, 0.18)',
    description: 'Verified sound material sacrifice or deep winning shot confirmed by Stockfish.',
  },
  great: {
    label: 'Great',
    shortLabel: 'Great',
    symbol: '!',
    color: '#5B9BD5',
    bgTint: 'rgba(91, 155, 213, 0.18)',
    description: 'Crucial move that finds a decisive attack or difficult defensive resource.',
  },
  best: {
    label: 'Best',
    shortLabel: 'Best',
    symbol: '★',
    color: '#F2C94C',
    bgTint: 'rgba(242, 201, 76, 0.16)',
    description: 'Matches Stockfish’s #1 candidate move within strict equivalence limits.',
  },
  excellent: {
    label: 'Excellent',
    shortLabel: 'Excl.',
    symbol: '✓+',
    color: '#D8BA68',
    bgTint: 'rgba(216, 186, 104, 0.15)',
    description: 'Strong move with negligible evaluation loss compared to the top engine line.',
  },
  strong_tactical: {
    label: 'Strong Tactical',
    shortLabel: 'Tactic',
    symbol: '⚔',
    color: '#E5B84B',
    bgTint: 'rgba(229, 184, 75, 0.16)',
    description: 'Forcing tactical shot (fork, pin, check, or win of material) backed by Stockfish.',
  },
  good: {
    label: 'Good',
    shortLabel: 'Good',
    symbol: '✓',
    color: '#C2B088',
    bgTint: 'rgba(194, 176, 136, 0.14)',
    description: 'Solid practical move that maintains most of the position’s evaluation.',
  },
  interesting: {
    label: 'Tricky',
    shortLabel: 'Tricky',
    symbol: '!?',
    color: '#E5A93B',
    bgTint: 'rgba(229, 169, 59, 0.17)',
    description: 'Sharp, tricky, or ambitious move that creates practical problems for the opponent.',
  },
  only_move: {
    label: 'Only Move',
    shortLabel: 'Only',
    symbol: '□',
    color: '#B59B6A',
    bgTint: 'rgba(181, 155, 106, 0.17)',
    description: 'The single move that holds the evaluation; every alternative drops sharply.',
  },
  forced: {
    label: 'Forced',
    shortLabel: 'Forced',
    symbol: '→',
    color: '#9A8E7A',
    bgTint: 'rgba(154, 142, 122, 0.15)',
    description: 'The only legal move available in this position.',
  },
  drawing_move: {
    label: 'Drawing Move',
    shortLabel: 'Draw',
    symbol: '=',
    color: '#8EA4C8',
    bgTint: 'rgba(142, 164, 200, 0.16)',
    description: 'Rescues a difficult or losing position into a defensible draw.',
  },
  game_changing: {
    label: 'Game-Changing',
    shortLabel: 'Swing',
    symbol: '⇅',
    color: '#F59E0B',
    bgTint: 'rgba(245, 158, 11, 0.18)',
    description: 'Dramatically flips the balance of the game from one side to the other.',
  },
  neutral: {
    label: 'Neutral',
    shortLabel: 'Neutral',
    symbol: '○',
    color: '#9C9488',
    bgTint: 'rgba(156, 148, 136, 0.14)',
    description: 'Quiet waiting or maintaining move with minimal change in balance.',
  },
  dubious: {
    label: 'Dubious',
    shortLabel: 'Dubious',
    symbol: '?!',
    color: '#D97706',
    bgTint: 'rgba(217, 119, 6, 0.17)',
    description: 'Questionable choice that concedes slight initiative or practical risk.',
  },
  inaccuracy: {
    label: 'Inaccuracy',
    shortLabel: 'Inacc.',
    symbol: '?!',
    color: '#EAB308',
    bgTint: 'rgba(234, 179, 8, 0.16)',
    description: 'Noticeable slip; a stronger continuation was available.',
  },
  mistake: {
    label: 'Mistake',
    shortLabel: 'Mistake',
    symbol: '?',
    color: '#F97316',
    bgTint: 'rgba(249, 115, 22, 0.16)',
    description: 'Significant deterioration giving the opponent concrete opportunities.',
  },
  blunder: {
    label: 'Blunder',
    shortLabel: 'Blunder',
    symbol: '??',
    color: '#EF4444',
    bgTint: 'rgba(239, 68, 68, 0.18)',
    description: 'Major error dropping decisive material, advantage, or allowing forced mate.',
  },
  missed_win: {
    label: 'Missed Win',
    shortLabel: 'Miss Win',
    symbol: '∅',
    color: '#FB7185',
    bgTint: 'rgba(251, 113, 133, 0.16)',
    description: 'Had a clearly winning position but let the decisive advantage slip.',
  },
  missed_mate: {
    label: 'Missed Mate',
    shortLabel: 'Miss M',
    symbol: 'M∅',
    color: '#DC2626',
    bgTint: 'rgba(220, 38, 38, 0.2)',
    description: 'Missed a forced checkmate sequence verified by Stockfish.',
  },
  uncertain: {
    label: 'Uncertain',
    shortLabel: 'Unc.',
    symbol: '…',
    color: '#94A3B8',
    bgTint: 'rgba(148, 163, 184, 0.12)',
    description: 'Insufficient engine depth or missing candidate data to classify reliably.',
  },
};

export interface ReviewedMove extends MoveRecord {
  classification: MoveClassification;
  evalBefore: number;
  evalAfter: number;
  scoreTypeBefore: 'cp' | 'mate';
  scoreTypeAfter: 'cp' | 'mate';
  winProbBefore: number;
  winProbAfter: number;
  winProbLoss: number;
  cpLoss: number;
  accuracy: number;
  bestMoveSan?: string;
  bestMoveUci?: string;
  pvSan?: string[];
  depthUsed?: number;
  confidence?: 'high' | 'medium' | 'low';
  phase: 'opening' | 'middlegame' | 'endgame';
  sacrifice: SacrificeAnalysis;
  tacticalNotes: string[];
  positionalNotes: string[];
  isBook: boolean;
  isForced: boolean;
  isErrorTactical: boolean;
  isErrorPositional: boolean;
  openingEco?: string;
  openingName?: string;
  annotationSymbol: string;
  badgeColor: string;
  explanation: string;
}

export interface CriticalMoment {
  ply: number;
  san: string;
  moveNumber: number;
  color: 'w' | 'b';
  classification: MoveClassification;
  winProbSwing: number;
  evalBeforeLabel: string;
  evalAfterLabel: string;
  bestMoveSan?: string;
  reason: string;
}

export interface PhaseAccuracy {
  opening: number | null;
  middlegame: number | null;
  endgame: number | null;
}

export interface GameReviewReport {
  reviewedMoves: ReviewedMove[];
  whiteStats: Record<MoveClassification, number>;
  blackStats: Record<MoveClassification, number>;
  whiteAccuracy: number;
  blackAccuracy: number;
  overallAccuracy: number;
  whitePhaseAccuracy: PhaseAccuracy;
  blackPhaseAccuracy: PhaseAccuracy;
  soundSacrifices: number;
  unsoundSacrifices: number;
  tacticalMistakes: number;
  positionalMistakes: number;
  criticalMoments: CriticalMoment[];
  strongestMove: ReviewedMove | null;
  weakestMove: ReviewedMove | null;
  biggestSwing: ReviewedMove | null;
  depthUsed: number;
  analyzedAt: number;
  summaryText: string;
}

export function emptyClassificationStats(): Record<MoveClassification, number> {
  return ALL_CLASSIFICATIONS.reduce(
    (acc, key) => {
      acc[key] = 0;
      return acc;
    },
    {} as Record<MoveClassification, number>
  );
}

/** Standard Lichess-style logistic centipawn → White winning percentage (0..100) */
export function scoreToWinPercent(scoreType: 'cp' | 'mate', scoreWhite: number): number {
  if (scoreType === 'mate') {
    return scoreWhite > 0 ? 100 : 0;
  }
  const clamped = Math.max(-2000, Math.min(2000, scoreWhite));
  return 50 + 50 * (2 / (1 + Math.exp(-0.00368208 * clamped)) - 1);
}

export function winPercentLossToAccuracy(winProbLoss: number): number {
  const loss = Math.max(0, winProbLoss);
  const acc = 103.1668 * Math.exp(-0.04354 * loss) - 3.1669;
  return Math.max(0, Math.min(100, acc));
}

function normalizeScoreCp(scoreType: 'cp' | 'mate', scoreWhite: number): number {
  if (scoreType === 'mate') {
    return scoreWhite > 0
      ? 10000 - Math.min(500, Math.abs(scoreWhite) * 20)
      : -10000 + Math.min(500, Math.abs(scoreWhite) * 20);
  }
  return scoreWhite;
}

function formatEvalBrief(scoreType: 'cp' | 'mate', scoreWhite: number): string {
  if (scoreType === 'mate') {
    return `${scoreWhite > 0 ? '+' : '-'}M${Math.abs(scoreWhite)}`;
  }
  const p = scoreWhite / 100;
  return `${p > 0 ? '+' : ''}${p.toFixed(1)}`;
}

/** Real opening book check: prefix match OR transposition match against precomputed finalFen */
function checkOpeningBook(sanHistory: string[], plyIndex: number, fenAfter: string): { isBook: boolean; eco?: string; name?: string } {
  if (plyIndex >= 22) return { isBook: false };
  const sub = sanHistory.slice(0, plyIndex + 1);

  const exactPrefix = OPENINGS_CATALOG.find((op) => {
    if (op.moves.length < sub.length) return false;
    for (let i = 0; i < sub.length; i++) {
      if (op.moves[i] !== sub[i]) return false;
    }
    return true;
  });
  if (exactPrefix) {
    return { isBook: true, eco: exactPrefix.eco, name: `${exactPrefix.openingGroup}: ${exactPrefix.name}` };
  }

  // Transposition detection using FEN placement + side to move + castling rights
  const fenKey = fenAfter.split(' ').slice(0, 3).join(' ');
  const trans = OPENINGS_CATALOG.find((op) => op.finalFen && op.finalFen.split(' ').slice(0, 3).join(' ') === fenKey);
  if (trans) {
    return { isBook: true, eco: trans.eco, name: `${trans.openingGroup}: ${trans.name} (transposition)` };
  }

  const detected = detectCurrentOpening(sub, fenAfter);
  if (detected && detected.moves.length >= sub.length) {
    return { isBook: true, eco: detected.eco, name: `${detected.openingGroup}: ${detected.name}` };
  }
  return { isBook: false };
}

function countLegalMoves(fen: string): number {
  try {
    return new Chess(fen).moves().length;
  } catch {
    return 20;
  }
}

export function classifyEvaluatedMove(params: {
  move: MoveRecord;
  plyIndex: number;
  sanHistory: string[];
  evalBefore: { scoreType: 'cp' | 'mate'; scoreWhite: number };
  evalAfter: { scoreType: 'cp' | 'mate'; scoreWhite: number };
  bestMoveUci?: string;
  bestMoveSan?: string;
  secondBestScoreType?: 'cp' | 'mate';
  secondBestScoreWhite?: number;
  pvSan?: string[];
  legalMovesCount?: number;
  searchDepth?: number;
  thresholds?: ClassificationThresholds;
}): {
  classification: MoveClassification;
  winProbBefore: number;
  winProbAfter: number;
  winProbLoss: number;
  cpLoss: number;
  accuracy: number;
  sacrifice: SacrificeAnalysis;
  isBook: boolean;
  isForced: boolean;
  openingEco?: string;
  openingName?: string;
  explanation: string;
} {
  const {
    move,
    plyIndex,
    sanHistory,
    evalBefore,
    evalAfter,
    bestMoveUci,
    bestMoveSan,
    secondBestScoreType,
    secondBestScoreWhite,
    pvSan = [],
    legalMovesCount,
    searchDepth,
    thresholds = DEFAULT_CLASSIFICATION_THRESHOLDS,
  } = params;

  const isWhite = move.color === 'w';
  const wpBefore = scoreToWinPercent(evalBefore.scoreType, evalBefore.scoreWhite);
  const wpAfter = scoreToWinPercent(evalAfter.scoreType, evalAfter.scoreWhite);
  const moverWpBefore = isWhite ? wpBefore : 100 - wpBefore;
  const moverWpAfter = isWhite ? wpAfter : 100 - wpAfter;
  const winProbLoss = Math.max(0, moverWpBefore - moverWpAfter);

  const cpBeforeNorm = normalizeScoreCp(evalBefore.scoreType, evalBefore.scoreWhite);
  const cpAfterNorm = normalizeScoreCp(evalAfter.scoreType, evalAfter.scoreWhite);
  const cpLoss = Math.max(0, isWhite ? cpBeforeNorm - cpAfterNorm : cpAfterNorm - cpBeforeNorm);
  const accuracy = winPercentLossToAccuracy(winProbLoss);
  const matchedBest = !!bestMoveUci && move.uci === bestMoveUci;

  const legalCount = legalMovesCount ?? countLegalMoves(move.fenBefore);
  const isForced = legalCount === 1;

  const bookInfo = checkOpeningBook(sanHistory, plyIndex, move.fenAfter);
  const sacrifice = analyzeSacrifice({
    move,
    evalBeforeCp: cpBeforeNorm,
    evalAfterCp: cpAfterNorm,
    winProbLoss,
    pvSan,
    isForced,
  });

  const altHint = bestMoveSan && !matchedBest ? ` Engine preferred ${bestMoveSan}.` : '';

  // 1. FORCED — literally the only legal move
  if (isForced) {
    return {
      classification: 'forced',
      winProbBefore: wpBefore,
      winProbAfter: wpAfter,
      winProbLoss,
      cpLoss,
      accuracy,
      sacrifice,
      isBook: bookInfo.isBook,
      isForced: true,
      openingEco: bookInfo.eco,
      openingName: bookInfo.name,
      explanation: `${move.san} is the only legal move in this position.`,
    };
  }

  // 2. BOOK — real opening theory match (prefix or transposition). Note: do NOT fake accuracy to 100!
  let secondDropIfKnown = 0;
  if (secondBestScoreWhite !== undefined && secondBestScoreType !== undefined) {
    const wpSecondTmp = scoreToWinPercent(secondBestScoreType, secondBestScoreWhite);
    secondDropIfKnown = moverWpAfter - (isWhite ? wpSecondTmp : 100 - wpSecondTmp);
  }
  if (bookInfo.isBook && winProbLoss <= 11 && secondDropIfKnown < 18) {
    return {
      classification: 'book',
      winProbBefore: wpBefore,
      winProbAfter: wpAfter,
      winProbLoss,
      cpLoss,
      accuracy,
      sacrifice,
      isBook: true,
      isForced: false,
      openingEco: bookInfo.eco,
      openingName: bookInfo.name,
      explanation: `${move.san} follows established theory (${bookInfo.eco ?? ''} ${bookInfo.name ?? ''}).`.trim(),
    };
  }

  // 3. MISSED MATE — forced mate existed for mover and vanished
  const hadMateForMover = evalBefore.scoreType === 'mate' && (isWhite ? evalBefore.scoreWhite > 0 : evalBefore.scoreWhite < 0);
  const keptMateForMover = evalAfter.scoreType === 'mate' && (isWhite ? evalAfter.scoreWhite > 0 : evalAfter.scoreWhite < 0);
  if (hadMateForMover && !keptMateForMover && winProbLoss >= 4) {
    return {
      classification: 'missed_mate',
      winProbBefore: wpBefore,
      winProbAfter: wpAfter,
      winProbLoss,
      cpLoss,
      accuracy,
      sacrifice,
      isBook: false,
      isForced: false,
      explanation: `${move.san} missed a forced checkmate in ${Math.abs(evalBefore.scoreWhite)}.${altHint}`,
    };
  }

  // 4. BRILLIANT — Chess.com-style: genuine sound or winning piece sacrifice that is best (or nearly best) and not already crushing
  if (
    sacrifice.isSacrifice &&
    (sacrifice.verdict === 'sound' || sacrifice.verdict === 'winning') &&
    (matchedBest || winProbLoss <= 2.0) &&
    moverWpBefore <= 88 &&
    move.san !== 'O-O' &&
    move.san !== 'O-O-O'
  ) {
    return {
      classification: 'brilliant',
      winProbBefore: wpBefore,
      winProbAfter: wpAfter,
      winProbLoss,
      cpLoss,
      accuracy: Math.max(accuracy, 98),
      sacrifice,
      isBook: false,
      isForced: false,
      explanation: `${sacrifice.title}! ${sacrifice.compensationFactors.slice(0, 2).join('. ')}.`,
    };
  }

  // 5. ONLY MOVE — played move holds eval while 2nd best drops sharply (>= 18% win or >= 220cp)
  if (secondBestScoreWhite !== undefined && secondBestScoreType !== undefined && (matchedBest || winProbLoss <= 2.5)) {
    const wpSecond = scoreToWinPercent(secondBestScoreType, secondBestScoreWhite);
    const moverWpSecond = isWhite ? wpSecond : 100 - wpSecond;
    const secondDrop = moverWpAfter - moverWpSecond;
    if (secondDrop >= 18) {
      return {
        classification: 'only_move',
        winProbBefore: wpBefore,
        winProbAfter: wpAfter,
        winProbLoss,
        cpLoss,
        accuracy: Math.max(accuracy, 97),
        sacrifice,
        isBook: false,
        isForced: false,
        explanation: `${move.san} is the only strong move — alternatives lose ~${secondDrop.toFixed(0)}% winning chances.`,
      };
    }
  }

  // 6. DRAWING MOVE — rescues a losing position into a draw
  if (moverWpBefore <= 32 && moverWpAfter >= 42 && moverWpAfter <= 58 && winProbLoss <= 3) {
    return {
      classification: 'drawing_move',
      winProbBefore: wpBefore,
      winProbAfter: wpAfter,
      winProbLoss,
      cpLoss,
      accuracy: Math.max(accuracy, 94),
      sacrifice,
      isBook: false,
      isForced: false,
      explanation: `${move.san} saves a difficult position and secures drawing chances (${formatEvalBrief(evalAfter.scoreType, evalAfter.scoreWhite)}).`,
    };
  }

  // 7. GAME-CHANGING MOVE — massive swing flipping who is winning
  const crossedSide = (wpBefore >= 64 && wpAfter <= 36) || (wpBefore <= 36 && wpAfter >= 64);
  if (crossedSide && Math.abs(wpAfter - wpBefore) >= 30 && winProbLoss <= 2) {
    return {
      classification: 'game_changing',
      winProbBefore: wpBefore,
      winProbAfter: wpAfter,
      winProbLoss,
      cpLoss,
      accuracy: Math.max(accuracy, 96),
      sacrifice,
      isBook: false,
      isForced: false,
      explanation: `${move.san} completely turns the tide (${formatEvalBrief(evalBefore.scoreType, evalBefore.scoreWhite)} → ${formatEvalBrief(evalAfter.scoreType, evalAfter.scoreWhite)}).`,
    };
  }

  // 8. MISSED WIN — clearly winning position thrown away
  if (moverWpBefore >= 78 && moverWpAfter <= 56 && winProbLoss >= 14) {
    return {
      classification: 'missed_win',
      winProbBefore: wpBefore,
      winProbAfter: wpAfter,
      winProbLoss,
      cpLoss,
      accuracy,
      sacrifice,
      isBook: false,
      isForced: false,
      explanation: `${move.san} let a winning position slip away (${formatEvalBrief(evalBefore.scoreType, evalBefore.scoreWhite)} → ${formatEvalBrief(evalAfter.scoreType, evalAfter.scoreWhite)}).${altHint}`,
    };
  }

  // 0. If engine depth is explicitly provided and too shallow for confident non-book/non-forced judgement
  if (searchDepth !== undefined && searchDepth > 0 && searchDepth < thresholds.minTrustedDepth && !bookInfo.isBook && !isForced) {
    return {
      classification: 'uncertain',
      winProbBefore: wpBefore,
      winProbAfter: wpAfter,
      winProbLoss,
      cpLoss,
      accuracy,
      sacrifice,
      isBook: false,
      isForced: false,
      explanation: `Depth ${searchDepth} is too shallow for a reliable classification — deepen analysis to confirm.`,
    };
  }

  // 9. GREAT / BEST — Chess.com-style: Great only when the move is clearly the ONLY strong move (>= 12% win gap over #2)
  if (matchedBest || (cpLoss <= thresholds.bestCpLoss && winProbLoss <= thresholds.bestWinLoss)) {
    let secondGap = 0;
    if (secondBestScoreWhite !== undefined && secondBestScoreType !== undefined) {
      const wpSecond = scoreToWinPercent(secondBestScoreType, secondBestScoreWhite);
      secondGap = moverWpAfter - (isWhite ? wpSecond : 100 - wpSecond);
    }
    if (secondGap >= 12 && moverWpBefore <= 90) {
      return {
        classification: 'great',
        winProbBefore: wpBefore,
        winProbAfter: wpAfter,
        winProbLoss,
        cpLoss,
        accuracy: Math.max(accuracy, 98),
        sacrifice,
        isBook: false,
        isForced: false,
        explanation: `${move.san} is the only critical move preserving the advantage (~${secondGap.toFixed(0)}% ahead of alternatives).`,
      };
    }

    const isForcingShot = (move.san.includes('+') || move.san.includes('#') || !!move.captured) && (moverWpAfter - moverWpBefore >= 6);
    if (isForcingShot) {
      return {
        classification: 'strong_tactical',
        winProbBefore: wpBefore,
        winProbAfter: wpAfter,
        winProbLoss,
        cpLoss,
        accuracy: Math.max(accuracy, 97),
        sacrifice,
        isBook: false,
        isForced: false,
        explanation: `${move.san} executes a strong forcing tactical move backed by Stockfish.`,
      };
    }

    return {
      classification: 'best',
      winProbBefore: wpBefore,
      winProbAfter: wpAfter,
      winProbLoss,
      cpLoss,
      accuracy: Math.max(accuracy, 97),
      sacrifice,
      isBook: false,
      isForced: false,
      explanation: matchedBest
        ? `${move.san} matches Stockfish’s #1 candidate move.`
        : `${move.san} equals the engine’s top line within ${Math.round(cpLoss)} cp.`,
    };
  }

  // 10. INTERESTING — speculative sacrifice creating real practical tension
  if (sacrifice.isSacrifice && sacrifice.verdict === 'speculative') {
    return {
      classification: 'interesting',
      winProbBefore: wpBefore,
      winProbAfter: wpAfter,
      winProbLoss,
      cpLoss,
      accuracy,
      sacrifice,
      isBook: false,
      isForced: false,
      explanation: `${move.san} is an ambitious, speculative sacrifice creating practical complications.${altHint}`,
    };
  }

  // 11. EXCELLENT / GOOD / NEUTRAL / DUBIOUS / INACCURACY / MISTAKE / BLUNDER
  if (winProbLoss <= thresholds.excellentWinLoss) {
    return {
      classification: 'excellent',
      winProbBefore: wpBefore,
      winProbAfter: wpAfter,
      winProbLoss,
      cpLoss,
      accuracy,
      sacrifice,
      isBook: false,
      isForced: false,
      explanation: `${move.san} keeps virtually the full evaluation.${altHint}`,
    };
  }
  if (winProbLoss <= thresholds.goodWinLoss) {
    const isQuietNeutral = !move.captured && !move.san.includes('+') && Math.abs(wpAfter - wpBefore) < 2.2 && moverWpAfter >= 42 && moverWpAfter <= 58;
    return {
      classification: isQuietNeutral ? 'neutral' : 'good',
      winProbBefore: wpBefore,
      winProbAfter: wpAfter,
      winProbLoss,
      cpLoss,
      accuracy,
      sacrifice,
      isBook: false,
      isForced: false,
      explanation: isQuietNeutral
        ? `${move.san} maintains balanced tension with minimal change.`
        : `${move.san} is a solid, playable move.${altHint}`,
    };
  }
  if (winProbLoss <= thresholds.dubiousWinLoss) {
    return {
      classification: 'dubious',
      winProbBefore: wpBefore,
      winProbAfter: wpAfter,
      winProbLoss,
      cpLoss,
      accuracy,
      sacrifice,
      isBook: false,
      isForced: false,
      explanation: `${move.san} is slightly dubious and concedes practical initiative.${altHint}`,
    };
  }
  if (winProbLoss <= thresholds.inaccuracyWinLoss) {
    return {
      classification: 'inaccuracy',
      winProbBefore: wpBefore,
      winProbAfter: wpAfter,
      winProbLoss,
      cpLoss,
      accuracy,
      sacrifice,
      isBook: false,
      isForced: false,
      explanation: `${move.san} slightly weakens the position.${altHint}`,
    };
  }
  if (winProbLoss <= thresholds.mistakeWinLoss) {
    return {
      classification: 'mistake',
      winProbBefore: wpBefore,
      winProbAfter: wpAfter,
      winProbLoss,
      cpLoss,
      accuracy,
      sacrifice,
      isBook: false,
      isForced: false,
      explanation: `${move.san} drops noticeable advantage (${formatEvalBrief(evalBefore.scoreType, evalBefore.scoreWhite)} → ${formatEvalBrief(evalAfter.scoreType, evalAfter.scoreWhite)}).${altHint}`,
    };
  }
  return {
    classification: 'blunder',
    winProbBefore: wpBefore,
    winProbAfter: wpAfter,
    winProbLoss,
    cpLoss,
    accuracy,
    sacrifice,
    isBook: false,
    isForced: false,
    explanation: `${move.san} is a serious blunder (${formatEvalBrief(evalBefore.scoreType, evalBefore.scoreWhite)} → ${formatEvalBrief(evalAfter.scoreType, evalAfter.scoreWhite)}).${altHint}`,
  };
}

/** Backwards-compatible wrapper for live banner */
export function classifyMoveAdvanced(
  move: MoveRecord,
  plyIndex: number,
  sanHistory: string[],
  evalBefore: number,
  evalAfter: number,
  bestMoveUci?: string,
  bestMoveSan?: string
) {
  const res = classifyEvaluatedMove({
    move,
    plyIndex,
    sanHistory,
    evalBefore: { scoreType: 'cp', scoreWhite: evalBefore },
    evalAfter: { scoreType: 'cp', scoreWhite: evalAfter },
    bestMoveUci,
    bestMoveSan,
  });
  const meta = CLASSIFICATION_META[res.classification];
  return {
    ...res,
    annotationSymbol: meta.symbol,
    badgeColor: meta.color,
  };
}

export function isMoveInBookOnly(sanHistory: string[], plyIndex: number, fenAfter: string): { isBook: boolean; eco?: string; name?: string } {
  return checkOpeningBook(sanHistory, plyIndex, fenAfter);
}

function avg(arr: number[]): number | null {
  if (arr.length === 0) return null;
  return Math.round((arr.reduce((a, b) => a + b, 0) / arr.length) * 10) / 10;
}

export function buildGameReviewReport(
  moves: MoveRecord[],
  evalsByPly: Map<number, RealMoveEval>,
  depthUsed: number
): GameReviewReport {
  const whiteStats = emptyClassificationStats();
  const blackStats = emptyClassificationStats();
  const sanHistory = moves.map((m) => m.san);

  const whiteAccs: number[] = [];
  const blackAccs: number[] = [];
  const whitePhase = { opening: [] as number[], middlegame: [] as number[], endgame: [] as number[] };
  const blackPhase = { opening: [] as number[], middlegame: [] as number[], endgame: [] as number[] };

  let soundSacrifices = 0;
  let unsoundSacrifices = 0;
  let tacticalMistakes = 0;
  let positionalMistakes = 0;

  const reviewedMoves: ReviewedMove[] = [];

  for (let i = 0; i < moves.length; i++) {
    const move = moves[i];
    const evalBeforeObj = evalsByPly.get(move.ply - 1) ?? {
      ply: move.ply - 1,
      scoreType: 'cp' as const,
      scoreWhite: 20,
      depth: 0,
    };
    const evalAfterObj = evalsByPly.get(move.ply) ?? {
      ply: move.ply,
      scoreType: 'cp' as const,
      scoreWhite: evalBeforeObj.scoreWhite,
      depth: 0,
    };

    const res = classifyEvaluatedMove({
      move,
      plyIndex: i,
      sanHistory,
      evalBefore: { scoreType: evalBeforeObj.scoreType, scoreWhite: evalBeforeObj.scoreWhite },
      evalAfter: { scoreType: evalAfterObj.scoreType, scoreWhite: evalAfterObj.scoreWhite },
      bestMoveUci: evalBeforeObj.bestMoveUci,
      bestMoveSan: evalBeforeObj.bestMoveSan,
      secondBestScoreType: evalBeforeObj.secondBestScoreType,
      secondBestScoreWhite: evalBeforeObj.secondBestScoreWhite,
      pvSan: evalAfterObj.pvSan ?? evalBeforeObj.pvSan,
      legalMovesCount: evalBeforeObj.legalMovesCount,
      searchDepth: evalBeforeObj.depth || undefined,
    });

    const phase = detectGamePhase(move.fenBefore, move.ply);
    const meta = CLASSIFICATION_META[res.classification];
    const motifsAfter = detectTacticalMotifs(move.fenAfter);
    const posAfter = analyzePositionalProfile(move.fenAfter, move.ply);

    if (res.sacrifice.isSacrifice) {
      if (['sound', 'winning', 'drawing_resource', 'forced'].includes(res.sacrifice.verdict)) soundSacrifices += 1;
      else unsoundSacrifices += 1;
    }

    const isError = ['mistake', 'blunder', 'missed_win', 'missed_mate'].includes(res.classification);
    const isErrorTactical = isError && (motifsAfter.some((m) => m.severity === 'high') || res.winProbLoss >= 18);
    const isErrorPositional = isError && !isErrorTactical;
    if (isErrorTactical) tacticalMistakes += 1;
    if (isErrorPositional) positionalMistakes += 1;

    if (move.color === 'w') {
      whiteStats[res.classification] += 1;
      whiteAccs.push(res.accuracy);
      whitePhase[phase].push(res.accuracy);
    } else {
      blackStats[res.classification] += 1;
      blackAccs.push(res.accuracy);
      blackPhase[phase].push(res.accuracy);
    }

    reviewedMoves.push({
      ...move,
      classification: res.classification,
      evalBefore: evalBeforeObj.scoreWhite,
      evalAfter: evalAfterObj.scoreWhite,
      scoreTypeBefore: evalBeforeObj.scoreType,
      scoreTypeAfter: evalAfterObj.scoreType,
      winProbBefore: res.winProbBefore,
      winProbAfter: res.winProbAfter,
      winProbLoss: res.winProbLoss,
      cpLoss: res.cpLoss,
      accuracy: res.accuracy,
      bestMoveSan: evalBeforeObj.bestMoveSan,
      bestMoveUci: evalBeforeObj.bestMoveUci,
      pvSan: evalBeforeObj.pvSan,
      depthUsed: evalBeforeObj.depth || depthUsed,
      confidence: evalBeforeObj.confidence,
      phase,
      sacrifice: res.sacrifice,
      tacticalNotes: motifsAfter.slice(0, 3).map((m) => m.title),
      positionalNotes: posAfter.highlights.slice(0, 3),
      isBook: res.isBook,
      isForced: res.isForced,
      isErrorTactical,
      isErrorPositional,
      openingEco: res.openingEco,
      openingName: res.openingName,
      annotationSymbol: meta.symbol,
      badgeColor: meta.color,
      explanation: res.explanation,
    });
  }

  const whiteAccuracy = avg(whiteAccs) ?? 100;
  const blackAccuracy = avg(blackAccs) ?? 100;
  const overallAccuracy = avg([...whiteAccs, ...blackAccs]) ?? 100;

  const criticalMoments: CriticalMoment[] = reviewedMoves
    .filter(
      (m) =>
        ['brilliant', 'great', 'only_move', 'game_changing', 'mistake', 'blunder', 'missed_win', 'missed_mate'].includes(
          m.classification
        ) || m.winProbLoss >= 12
    )
    .sort((a, b) => b.winProbLoss + (b.classification === 'brilliant' ? 15 : 0) - (a.winProbLoss + (a.classification === 'brilliant' ? 15 : 0)))
    .slice(0, 10)
    .sort((a, b) => a.ply - b.ply)
    .map((m) => ({
      ply: m.ply,
      san: m.san,
      moveNumber: Math.ceil(m.ply / 2),
      color: m.color,
      classification: m.classification,
      winProbSwing: Math.round(m.winProbLoss * 10) / 10,
      evalBeforeLabel: formatEvalBrief(m.scoreTypeBefore, m.evalBefore),
      evalAfterLabel: formatEvalBrief(m.scoreTypeAfter, m.evalAfter),
      bestMoveSan: m.bestMoveSan,
      reason: m.explanation,
    }));

  const nonBook = reviewedMoves.filter((m) => !m.isBook && !m.isForced);
  const strongestMove =
    nonBook.find((m) => m.classification === 'brilliant') ??
    nonBook.find((m) => m.classification === 'great') ??
    nonBook.find((m) => m.classification === 'only_move') ??
    [...nonBook].sort((a, b) => b.accuracy - a.accuracy)[0] ??
    null;

  const weakestMove = [...nonBook].sort((a, b) => b.winProbLoss - a.winProbLoss)[0] ?? null;
  const biggestSwing =
    [...reviewedMoves].sort(
      (a, b) => Math.abs(b.winProbAfter - b.winProbBefore) - Math.abs(a.winProbAfter - a.winProbBefore)
    )[0] ?? null;

  const summaryText = `Stockfish depth ${depthUsed} evaluated ${reviewedMoves.length} plies. White: ${whiteAccuracy.toFixed(
    1
  )}% | Black: ${blackAccuracy.toFixed(1)}%. Found ${soundSacrifices} sound sacrifice(s), ${tacticalMistakes} tactical error(s), and ${positionalMistakes} positional error(s).`;

  return {
    reviewedMoves,
    whiteStats,
    blackStats,
    whiteAccuracy,
    blackAccuracy,
    overallAccuracy,
    whitePhaseAccuracy: {
      opening: avg(whitePhase.opening),
      middlegame: avg(whitePhase.middlegame),
      endgame: avg(whitePhase.endgame),
    },
    blackPhaseAccuracy: {
      opening: avg(blackPhase.opening),
      middlegame: avg(blackPhase.middlegame),
      endgame: avg(blackPhase.endgame),
    },
    soundSacrifices,
    unsoundSacrifices,
    tacticalMistakes,
    positionalMistakes,
    criticalMoments,
    strongestMove,
    weakestMove,
    biggestSwing,
    depthUsed,
    analyzedAt: Date.now(),
    summaryText,
  };
}

export function exportReviewReportText(report: GameReviewReport, openingName?: string): string {
  const lines: string[] = [
    'Crown & Oak — Stockfish Professional Game Review',
    `Date: ${new Date(report.analyzedAt).toISOString().slice(0, 10)}`,
    `Engine Depth: ${report.depthUsed}`,
    openingName ? `Opening: ${openingName}` : '',
    '',
    `White Accuracy: ${report.whiteAccuracy.toFixed(1)}% | Black Accuracy: ${report.blackAccuracy.toFixed(1)}%`,
    `Sound Sacrifices: ${report.soundSacrifices} | Unsound: ${report.unsoundSacrifices}`,
    `Tactical Mistakes: ${report.tacticalMistakes} | Positional Mistakes: ${report.positionalMistakes}`,
    '',
    'Move-by-Move:',
    ...report.reviewedMoves.map((m) => {
      const mn = Math.ceil(m.ply / 2);
      const meta = CLASSIFICATION_META[m.classification];
      return `  ${mn}.${m.color === 'b' ? '..' : ''} ${m.san} ${meta.symbol} [${meta.label}] | ${formatEvalBrief(
        m.scoreTypeAfter,
        m.evalAfter
      )} | ${m.accuracy.toFixed(0)}% | ${m.explanation}`;
    }),
  ].filter((l) => l !== '');
  return lines.join('\n');
}
