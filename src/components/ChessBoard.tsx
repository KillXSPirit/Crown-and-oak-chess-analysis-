import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Chess, type Square } from 'chess.js';
import type {
  AnnotationColor,
  BoardArrowAnnotation,
  BoardThemeId,
  BoardPiece,
  EngineLine,
  MoveClassification,
  MoveRecord,
  PieceColor,
  PieceStyleId,
  PieceType,
  SquareAnnotation,
} from '../types/chess';
import { CLASSIFICATION_META } from '../utils/gameReview';
import { ChessPiece, ChessPieceDefs } from './ChessPiece';
import { ClassificationIcon } from './ClassificationBadge';

interface BoardSquareProps {
  sq: Square;
  file: string;
  rank: string;
  isLight: boolean;
  showRankCoord: boolean;
  showFileCoord: boolean;
  piece: BoardPiece | undefined;
  pieceStyle: PieceStyleId;
  turn: PieceColor;
  isEditorMode: boolean;
  editorBrush: BoardPiece | 'erase' | null;
  isSelected: boolean;
  isLastMove: boolean;
  isLegal: boolean;
  isHovered: boolean;
  isCheckedKing: boolean;
  isDraggedSource: boolean;
  userMarkColor: AnnotationColor | undefined;
  glideKey: string | undefined;
  glideDxPx: number;
  glideDyPx: number;
  animationSpeedMs: number;
  ghostPiece: BoardPiece | null;
  ghostKey: string | undefined;
  landingKey: string | undefined;
  classification: MoveClassification | null;
  onSquareClick: (sq: string) => void;
  onSquareRightDown: (e: React.MouseEvent, sq: string) => void;
  onSquareRightUp: (e: React.MouseEvent, sq: string) => void;
  onPiecePointerDown: (e: React.PointerEvent, sq: string, piece: BoardPiece) => void;
}

const BoardSquare = React.memo<BoardSquareProps>(({
  sq,
  file,
  rank,
  isLight,
  showRankCoord,
  showFileCoord,
  piece,
  pieceStyle,
  turn,
  isEditorMode,
  editorBrush,
  isSelected,
  isLastMove,
  isLegal,
  isHovered,
  isCheckedKing,
  isDraggedSource,
  userMarkColor,
  glideKey,
  glideDxPx,
  glideDyPx,
  animationSpeedMs,
  ghostPiece,
  ghostKey,
  landingKey,
  classification,
  onSquareClick,
  onSquareRightDown,
  onSquareRightUp,
  onPiecePointerDown,
}) => {
  const isGliding = glideKey !== undefined && !isDraggedSource;
  const meta = classification ? CLASSIFICATION_META[classification] : null;

  return (
    <div
      onClick={() => onSquareClick(sq)}
      onMouseDown={(e) => {
        if (e.button === 2) onSquareRightDown(e, sq);
      }}
      onMouseUp={(e) => {
        if (e.button === 2) onSquareRightUp(e, sq);
      }}
      onPointerDown={(e) => {
        if (piece && !isEditorMode) onPiecePointerDown(e, sq, piece);
      }}
      className={`relative flex items-center justify-center ${
        isLight ? 'wood-light' : 'wood-dark'
      } ${
        isEditorMode
          ? editorBrush === 'erase'
            ? 'cursor-not-allowed'
            : 'cursor-crosshair'
          : piece && piece.color === turn
            ? 'cursor-grab active:cursor-grabbing'
            : isLegal
              ? 'cursor-pointer'
              : 'cursor-default'
      }`}
      style={{ touchAction: piece && piece.color === turn && !isEditorMode ? 'none' : 'auto' }}
      data-square={sq}
    >
      {isLastMove && !isSelected && (
        <div
          className="absolute inset-0 pointer-events-none"
          style={{
            backgroundColor: isLight
              ? 'var(--last-move-light, var(--last-move-tint, rgba(123, 196, 54, 0.34)))'
              : 'var(--last-move-dark, var(--last-move-tint, rgba(123, 196, 54, 0.34)))',
          }}
        />
      )}

      {isSelected && (
        <div className="absolute inset-0 bg-[#E8B84B]/55 pointer-events-none" />
      )}

      {userMarkColor && (
        <div
          className="absolute inset-0 pointer-events-none"
          style={{ backgroundColor: ANNOTATION_HEX[userMarkColor].fill }}
        />
      )}

      {isHovered && (
        <div className="absolute inset-0 ring-3 ring-inset ring-[#F3D17A]/90 pointer-events-none" />
      )}

      {isCheckedKing && (
        <div
          className="absolute inset-0 pointer-events-none"
          style={{
            background:
              'radial-gradient(circle, rgba(220,38,38,0.88) 0%, rgba(220,38,38,0.38) 58%, transparent 78%)',
          }}
        />
      )}

      {showRankCoord && (
        <span
          className="absolute top-0.5 left-1 font-mono-tabular text-[10px] font-bold leading-none pointer-events-none opacity-90"
          style={{
            color: isLight
              ? 'var(--coord-light, rgba(0, 0, 0, 0.58))'
              : 'var(--coord-dark, rgba(255, 255, 255, 0.82))',
          }}
        >
          {rank}
        </span>
      )}
      {showFileCoord && (
        <span
          className="absolute bottom-0.5 right-1 font-mono-tabular text-[10px] font-bold leading-none pointer-events-none opacity-90"
          style={{
            color: isLight
              ? 'var(--coord-light, rgba(0, 0, 0, 0.58))'
              : 'var(--coord-dark, rgba(255, 255, 255, 0.82))',
          }}
        >
          {file}
        </span>
      )}

      {isLegal && !piece && (
        <div className="w-[30%] h-[30%] rounded-full bg-black/25 pointer-events-none z-10 animate-indicator-in" />
      )}
      {isLegal && piece && (
        <div className="absolute inset-[6%] rounded-full border-[4px] border-black/35 pointer-events-none z-10 animate-indicator-in" />
      )}

      {landingKey !== undefined && !isDraggedSource && (
        <div
          key={landingKey}
          className="absolute inset-[10%] rounded-full border-2 border-white/75 pointer-events-none z-15 animate-landing-pulse"
          style={
            {
              '--pulse-ms': `${Math.max(180, animationSpeedMs + 100)}ms`,
            } as React.CSSProperties
          }
        />
      )}

      {ghostPiece && ghostKey !== undefined && (
        <div
          key={ghostKey}
          className="absolute inset-[7%] pointer-events-none z-15 animate-capture-fade"
          style={
            {
              '--capture-ms': `${Math.max(120, animationSpeedMs)}ms`,
            } as React.CSSProperties
          }
        >
          <ChessPiece type={ghostPiece.type} color={ghostPiece.color} pieceStyle={pieceStyle} useSharedDefs />
        </div>
      )}

      {piece && !isDraggedSource && (
        <div
          key={isGliding ? glideKey : 'piece'}
          className={`w-[86%] h-[86%] pointer-events-none ${
            isGliding ? 'z-25 animate-piece-glide' : 'z-20'
          }`}
          style={
            isGliding
              ? ({
                  '--glide-x': `${glideDxPx}px`,
                  '--glide-y': `${glideDyPx}px`,
                  '--glide-ms': `${animationSpeedMs}ms`,
                } as React.CSSProperties)
              : undefined
          }
        >
          <ChessPiece type={piece.type} color={piece.color} pieceStyle={pieceStyle} useSharedDefs />
        </div>
      )}

      {meta && classification && (
        <div
          key={`${sq}-${classification}`}
          className="absolute top-0.5 right-0.5 w-[38%] h-[38%] min-w-[24px] min-h-[24px] max-w-[36px] max-h-[36px] rounded-full flex items-center justify-center pointer-events-none border-2 border-[#12100C] ring-1 ring-white/40 ring-inset animate-badge-pop"
          style={{
            zIndex: 28,
            backgroundColor: meta.color,
            boxShadow: '0 2px 6px rgba(0,0,0,0.65)',
          }}
          title={`${meta.label} (${meta.symbol}): ${meta.description}`}
        >
          <ClassificationIcon classification={classification} size={18} inverted />
        </div>
      )}
    </div>
  );
});

const FILES = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'] as const;
const REVERSED_FILES = ['h', 'g', 'f', 'e', 'd', 'c', 'b', 'a'] as const;
const RANKS = ['8', '7', '6', '5', '4', '3', '2', '1'] as const;
const REVERSED_RANKS = ['1', '2', '3', '4', '5', '6', '7', '8'] as const;

const ANNOTATION_HEX: Record<AnnotationColor, { arrow: string; fill: string }> = {
  gold: { arrow: '#EAB308', fill: 'rgba(234, 179, 8, 0.42)' },
  green: { arrow: '#22C55E', fill: 'rgba(34, 197, 94, 0.40)' },
  red: { arrow: '#EF4444', fill: 'rgba(239, 68, 68, 0.44)' },
  blue: { arrow: '#3B82F6', fill: 'rgba(59, 130, 246, 0.42)' },
};

function getAnnotationColor(e: { shiftKey?: boolean; altKey?: boolean; ctrlKey?: boolean; metaKey?: boolean }): AnnotationColor {
  if (e.shiftKey) return 'red';
  if (e.altKey) return 'blue';
  if (e.ctrlKey || e.metaKey) return 'green';
  return 'gold';
}

interface PromotionPending {
  from: string;
  to: string;
  color: PieceColor;
}

interface ActiveDragSession {
  pointerId: number;
  from: string;
  piece: BoardPiece;
  startX: number;
  startY: number;
  clientX: number;
  clientY: number;
  active: boolean;
}

interface ChessBoardProps {
  fen: string;
  orientation: 'white' | 'black';
  boardSizePx: number;
  showCoordinates: boolean;
  showLegalMoves: boolean;
  showArrows: boolean;
  animationSpeedMs?: number;
  boardTheme: BoardThemeId;
  pieceStyle?: PieceStyleId;
  lastMove: MoveRecord | null;
  lastMoveClassification?: MoveClassification | null;
  engineLines: EngineLine[];
  engineLinesFen?: string;
  opponentReplyUci?: string | null;
  isPreviewing?: boolean;
  isEditorMode?: boolean;
  editorBrush?: BoardPiece | 'erase' | null;
  onEditorSquareClick?: (square: string) => void;
  onMove: (from: string, to: string, promotion?: PieceType) => boolean;
}

export function isLightSquare(file: string, rank: string | number): boolean {
  const fileIdx = FILES.indexOf(file as (typeof FILES)[number]);
  const rankNum = typeof rank === 'number' ? rank : parseInt(rank, 10);
  if (fileIdx < 0 || Number.isNaN(rankNum)) return false;
  // Standard chess parity: a1 (0 + 1 = 1) is DARK, h1 (7 + 1 = 8) is LIGHT, a8 (0 + 8 = 8) is LIGHT, h8 (7 + 8 = 15) is DARK
  return (fileIdx + rankNum) % 2 === 0;
}

export function getCastleRookMove(lastMove: MoveRecord): { from: string; to: string } | null {
  if (!lastMove.flags) return null;
  const isWhite = lastMove.color === 'w';
  if (lastMove.flags.includes('k')) {
    return isWhite ? { from: 'h1', to: 'f1' } : { from: 'h8', to: 'f8' };
  }
  if (lastMove.flags.includes('q')) {
    return isWhite ? { from: 'a1', to: 'd1' } : { from: 'a8', to: 'd8' };
  }
  return null;
}

function squareToGrid(square: string, orientation: 'white' | 'black'): { col: number; row: number } {
  const fileIdx = FILES.indexOf(square[0] as (typeof FILES)[number]);
  const rankIdx = RANKS.indexOf(square[1] as (typeof RANKS)[number]);
  if (orientation === 'white') {
    return { col: fileIdx, row: rankIdx };
  }
  return { col: 7 - fileIdx, row: 7 - rankIdx };
}

function squareCenterSvg(square: string, orientation: 'white' | 'black'): { x: number; y: number } {
  const { col, row } = squareToGrid(square, orientation);
  return { x: col * 100 + 50, y: row * 100 + 50 };
}

export interface ArrowPolygonGeometry {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  headPoints: string;
}

/**
 * Pure SVG shaft + triangle arrowhead geometry.
 * Avoids <defs><marker> URL references which can disappear or flicker on mobile WebKit/iOS Safari
 * under GPU compositing or reduced-effects modes.
 */
export function computeArrowGeometry(
  sx: number,
  sy: number,
  ex: number,
  ey: number,
  options: {
    startOffset?: number;
    endOffset?: number;
    headLength?: number;
    headWidth?: number;
  } = {}
): ArrowPolygonGeometry | null {
  const dx = ex - sx;
  const dy = ey - sy;
  const len = Math.hypot(dx, dy);
  if (len < 1) return null;

  const ux = dx / len;
  const uy = dy / len;
  const px = -uy;
  const py = ux;

  const startOffset = options.startOffset ?? 16;
  const endOffset = options.endOffset ?? 10;
  const headLength = Math.min(options.headLength ?? 34, Math.max(16, (len - startOffset - endOffset) * 0.55));
  const headHalfWidth = (options.headWidth ?? 36) / 2;

  const tipX = ex - ux * endOffset;
  const tipY = ey - uy * endOffset;
  const baseX = tipX - ux * headLength;
  const baseY = tipY - uy * headLength;

  const x1 = sx + ux * startOffset;
  const y1 = sy + uy * startOffset;
  // Slightly overlap shaft into arrowhead base so there is never a hairline seam
  const x2 = baseX + ux * 3;
  const y2 = baseY + uy * 3;

  const leftX = baseX + px * headHalfWidth;
  const leftY = baseY + py * headHalfWidth;
  const rightX = baseX - px * headHalfWidth;
  const rightY = baseY - py * headHalfWidth;

  return {
    x1,
    y1,
    x2,
    y2,
    headPoints: `${tipX.toFixed(1)},${tipY.toFixed(1)} ${leftX.toFixed(1)},${leftY.toFixed(1)} ${rightX.toFixed(1)},${rightY.toFixed(1)}`,
  };
}

export const ChessBoard: React.FC<ChessBoardProps> = React.memo(({
  fen,
  orientation,
  boardSizePx,
  showCoordinates,
  showLegalMoves,
  showArrows,
  animationSpeedMs = 160,
  boardTheme,
  pieceStyle = 'staunton',
  lastMove,
  lastMoveClassification = null,
  engineLines,
  engineLinesFen,
  opponentReplyUci = null,
  isPreviewing = false,
  isEditorMode = false,
  editorBrush = null,
  onEditorSquareClick,
  onMove,
}) => {
  const boardRef = useRef<HTMLDivElement | null>(null);
  const [selectedSquare, setSelectedSquare] = useState<string | null>(null);
  const [promotionPending, setPromotionPending] = useState<PromotionPending | null>(null);
  const [userArrows, setUserArrows] = useState<BoardArrowAnnotation[]>([]);
  const [userSquares, setUserSquares] = useState<SquareAnnotation[]>([]);
  const rightDragRef = useRef<{ from: string; color: AnnotationColor } | null>(null);
  const [dragVisual, setDragVisual] = useState<{
    from: string;
    piece: BoardPiece;
    active: boolean;
  } | null>(null);
  const [hoverSquare, setHoverSquare] = useState<string | null>(null);
  const dragSessionRef = useRef<ActiveDragSession | null>(null);
  const dragGhostRef = useRef<HTMLDivElement | null>(null);
  const droppedMoveKeyRef = useRef<string | null>(null);
  const pendingMoveLockRef = useRef<boolean>(false);
  const lastOrientationRef = useRef<'white' | 'black'>(orientation);
  const lastAnimatedMoveKeyRef = useRef<string | null>(null);
  const replyValidCacheRef = useRef<Map<string, boolean>>(new Map());

  const { piecesMap, turn, checkedKingSquare, legalMovesBySquare } = useMemo(() => {
    const map = new Map<string, BoardPiece>();
    let currentTurn: PieceColor = 'w';
    let checkSq: string | null = null;
    const movesMap = new Map<string, Set<string>>();

    try {
      const chess = new Chess();
      chess.load(fen, { skipValidation: true });
      currentTurn = chess.turn();

      const board = chess.board();
      for (let r = 0; r < 8; r++) {
        for (let c = 0; c < 8; c++) {
          const cell = board[r][c];
          if (cell) {
            map.set(cell.square, { type: cell.type, color: cell.color });
          }
        }
      }

      if (!isEditorMode) {
        try {
          if (chess.isCheck()) {
            const kings = chess.findPiece({ type: 'k', color: currentTurn });
            if (kings.length > 0) checkSq = kings[0];
          }
          const legal = chess.moves({ verbose: true });
          for (const m of legal) {
            let set = movesMap.get(m.from);
            if (!set) {
              set = new Set<string>();
              movesMap.set(m.from, set);
            }
            set.add(m.to);
          }
        } catch {
          // Incomplete editor board may not have both kings
        }
      }
    } catch {
      // Fallback empty
    }

    return {
      piecesMap: map,
      turn: currentTurn,
      checkedKingSquare: checkSq,
      legalMovesBySquare: movesMap,
    };
  }, [fen, isEditorMode]);

  useEffect(() => {
    dragSessionRef.current = null;
    setDragVisual((prev) => (prev === null ? prev : null));
    setHoverSquare((prev) => (prev === null ? prev : null));
    setSelectedSquare((prev) => (prev === null ? prev : null));
    setPromotionPending((prev) => (prev === null ? prev : null));
    setUserArrows((prev) => (prev.length === 0 ? prev : []));
    setUserSquares((prev) => (prev.length === 0 ? prev : []));
  }, [fen]);

  // Synchronous glide map for primary piece AND castling rook + capture ghost + landing pulse.
  // Explicitly suppresses animation when flipping the board or jumping via Undo/Redo/Restart to same key.
  const moveVisuals = useMemo(() => {
    const glides = new Map<string, { key: string; dxPx: number; dyPx: number }>();
    let capturedGhost: { key: string; square: string; piece: BoardPiece } | null = null;
    let landingKey: { key: string; square: string } | null = null;

    const orientationChanged = lastOrientationRef.current !== orientation;
    lastOrientationRef.current = orientation;

    if (!lastMove || isPreviewing || isEditorMode || animationSpeedMs <= 0) {
      lastAnimatedMoveKeyRef.current = lastMove ? `${lastMove.ply}-${lastMove.uci}` : null;
      return { glides, capturedGhost, landingKey };
    }

    const baseKey = `${lastMove.ply}-${lastMove.uci}`;
    if (orientationChanged && lastAnimatedMoveKeyRef.current === baseKey) {
      return { glides, capturedGhost, landingKey };
    }
    lastAnimatedMoveKeyRef.current = baseKey;

    const wasDroppedHere = droppedMoveKeyRef.current === `${lastMove.from}${lastMove.to}`;
    const sqSize = (boardSizePx - 16) / 8;

    if (!wasDroppedHere) {
      const fromGrid = squareToGrid(lastMove.from, orientation);
      const toGrid = squareToGrid(lastMove.to, orientation);
      const dxPx = Math.round((fromGrid.col - toGrid.col) * sqSize);
      const dyPx = Math.round((fromGrid.row - toGrid.row) * sqSize);
      if (dxPx !== 0 || dyPx !== 0) {
        glides.set(lastMove.to, { key: `p-${baseKey}`, dxPx, dyPx });
      }
    }

    // Castling: smoothly glide the rook synchronously alongside the king!
    const rookMove = getCastleRookMove(lastMove);
    if (rookMove) {
      const rf = squareToGrid(rookMove.from, orientation);
      const rt = squareToGrid(rookMove.to, orientation);
      const rdx = Math.round((rf.col - rt.col) * sqSize);
      const rdy = Math.round((rf.row - rt.row) * sqSize);
      if (rdx !== 0 || rdy !== 0) {
        glides.set(rookMove.to, { key: `r-${baseKey}`, dxPx: rdx, dyPx: rdy });
      }
    }

    // Capture fade-out ghost (handles standard captures AND en passant)
    if (lastMove.captured) {
      const isEnPassant = lastMove.flags.includes('e');
      const capturedSq = isEnPassant
        ? `${lastMove.to[0]}${lastMove.from[1]}`
        : lastMove.to;
      capturedGhost = {
        key: `cap-${baseKey}`,
        square: capturedSq,
        piece: {
          type: lastMove.captured,
          color: lastMove.color === 'w' ? 'b' : 'w',
        },
      };
    }

    landingKey = { key: `land-${baseKey}`, square: lastMove.to };
    return { glides, capturedGhost, landingKey };
  }, [lastMove, orientation, boardSizePx, isPreviewing, isEditorMode, animationSpeedMs]);

  const orderedFiles = orientation === 'white' ? FILES : REVERSED_FILES;
  const orderedRanks = orientation === 'white' ? RANKS : REVERSED_RANKS;

  const legalTargets = useMemo(() => {
    const src = dragVisual?.active ? dragVisual.from : selectedSquare;
    if (!src) return new Set<string>();
    return legalMovesBySquare.get(src) ?? new Set<string>();
  }, [dragVisual, selectedSquare, legalMovesBySquare]);

  const innerSize = Math.max(280, boardSizePx - 16);
  const squareSize = innerSize / 8;

  const getSquareFromPoint = (clientX: number, clientY: number): string | null => {
    const el = boardRef.current;
    if (!el) return null;
    const rect = el.getBoundingClientRect();
    if (
      clientX < rect.left ||
      clientX > rect.right ||
      clientY < rect.top ||
      clientY > rect.bottom
    ) {
      return null;
    }
    const col = Math.min(7, Math.max(0, Math.floor(((clientX - rect.left) / rect.width) * 8)));
    const row = Math.min(7, Math.max(0, Math.floor(((clientY - rect.top) / rect.height) * 8)));
    return `${orderedFiles[col]}${orderedRanks[row]}`;
  };

  const attemptMove = (from: string, to: string): boolean => {
    if (from === to || pendingMoveLockRef.current) return false;
    const piece = piecesMap.get(from);
    if (!piece) return false;

    const legal = legalMovesBySquare.get(from);
    if (!legal || !legal.has(to)) return false;

    const isPromotion =
      piece.type === 'p' &&
      ((piece.color === 'w' && to[1] === '8') || (piece.color === 'b' && to[1] === '1'));

    if (isPromotion) {
      setPromotionPending({ from, to, color: piece.color });
      setSelectedSquare(null);
      return true;
    }

    pendingMoveLockRef.current = true;
    try {
      const ok = onMove(from, to);
      if (ok) {
        setSelectedSquare(null);
      }
      return ok;
    } finally {
      window.setTimeout(() => {
        pendingMoveLockRef.current = false;
      }, 25);
    }
  };

  // Live refs so window drag listeners attach ONCE per drag session (zero listener churn!)
  const getSquareFromPointRef = useRef(getSquareFromPoint);
  getSquareFromPointRef.current = getSquareFromPoint;
  const attemptMoveRef = useRef(attemptMove);
  attemptMoveRef.current = attemptMove;
  const squareSizeRef = useRef(squareSize);
  squareSizeRef.current = squareSize;
  const suppressNextClickRef = useRef(false);
  const isDraggingSession = dragVisual !== null;

  // Position the floating ghost directly via DOM transform for silky 60–120fps tracking
  const syncGhostTransform = (clientX: number, clientY: number) => {
    const ghost = dragGhostRef.current;
    if (!ghost) return;
    const half = squareSizeRef.current / 2;
    ghost.style.transform = `translate3d(${clientX - half}px, ${clientY - half}px, 0) scale(1.12)`;
  };

  useEffect(() => {
    if (dragVisual?.active && dragSessionRef.current) {
      syncGhostTransform(dragSessionRef.current.clientX, dragSessionRef.current.clientY);
    }
  }, [dragVisual?.active]);

  useEffect(() => {
    if (!isDraggingSession) return;

    const clearDrag = () => {
      dragSessionRef.current = null;
      setDragVisual(null);
      setHoverSquare(null);
    };

    const handlePointerMove = (e: PointerEvent) => {
      const session = dragSessionRef.current;
      if (!session || e.pointerId !== session.pointerId) return;

      session.clientX = e.clientX;
      session.clientY = e.clientY;

      const dist = Math.hypot(e.clientX - session.startX, e.clientY - session.startY);
      if (!session.active && dist > 5) {
        session.active = true;
        setSelectedSquare(session.from);
        setDragVisual({ from: session.from, piece: session.piece, active: true });
      }

      if (session.active) {
        if (e.cancelable) e.preventDefault();
        syncGhostTransform(e.clientX, e.clientY);
        const sq = getSquareFromPointRef.current(e.clientX, e.clientY);
        setHoverSquare((prev) => (prev === sq ? prev : sq));
      }
    };

    const handleTouchMove = (e: TouchEvent) => {
      if (dragSessionRef.current?.active && e.cancelable) {
        e.preventDefault();
      }
    };

    const handlePointerEnd = (e: PointerEvent) => {
      const session = dragSessionRef.current;
      if (!session || e.pointerId !== session.pointerId) return;

      if (session.active) {
        suppressNextClickRef.current = true;
        window.setTimeout(() => {
          suppressNextClickRef.current = false;
        }, 65);
        const targetSq = getSquareFromPointRef.current(e.clientX, e.clientY);
        if (targetSq && targetSq !== session.from) {
          droppedMoveKeyRef.current = `${session.from}${targetSq}`;
          const ok = attemptMoveRef.current(session.from, targetSq);
          if (!ok) {
            droppedMoveKeyRef.current = null;
          } else {
            window.setTimeout(() => {
              droppedMoveKeyRef.current = null;
            }, 60);
          }
        }
      }
      clearDrag();
    };

    const handleVisibilityOrBlur = () => {
      if (dragSessionRef.current) clearDrag();
    };

    window.addEventListener('pointermove', handlePointerMove, { passive: false });
    window.addEventListener('touchmove', handleTouchMove, { passive: false });
    window.addEventListener('pointerup', handlePointerEnd);
    window.addEventListener('pointercancel', handlePointerEnd);
    window.addEventListener('blur', handleVisibilityOrBlur);
    document.addEventListener('visibilitychange', handleVisibilityOrBlur);
    return () => {
      window.removeEventListener('pointermove', handlePointerMove);
      window.removeEventListener('touchmove', handleTouchMove);
      window.removeEventListener('pointerup', handlePointerEnd);
      window.removeEventListener('pointercancel', handlePointerEnd);
      window.removeEventListener('blur', handleVisibilityOrBlur);
      document.removeEventListener('visibilitychange', handleVisibilityOrBlur);
    };
  }, [isDraggingSession]);

  const handleSquareClickImplRef = useRef<(sq: string) => void>(() => {});
  handleSquareClickImplRef.current = (sq: string) => {
    if (suppressNextClickRef.current) {
      suppressNextClickRef.current = false;
      return;
    }
    if (userArrows.length > 0 || userSquares.length > 0) {
      setUserArrows([]);
      setUserSquares([]);
    }
    if (isEditorMode) {
      onEditorSquareClick?.(sq);
      return;
    }
    if (promotionPending) return;

    const clickedPiece = piecesMap.get(sq);

    if (selectedSquare) {
      if (selectedSquare === sq) {
        setSelectedSquare(null);
        return;
      }
      if (legalTargets.has(sq)) {
        attemptMove(selectedSquare, sq);
        return;
      }
      if (clickedPiece && clickedPiece.color === turn) {
        setSelectedSquare(sq);
        return;
      }
      setSelectedSquare(null);
      return;
    }

    if (clickedPiece && clickedPiece.color === turn) {
      setSelectedSquare(sq);
    }
  };
  const handleSquareClick = useCallback((sq: string) => {
    handleSquareClickImplRef.current(sq);
  }, []);

  const handlePiecePointerDownImplRef = useRef<(e: React.PointerEvent, sq: string, piece: BoardPiece) => void>(() => {});
  handlePiecePointerDownImplRef.current = (e: React.PointerEvent, sq: string, piece: BoardPiece) => {
    if (isEditorMode || promotionPending) return;
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    if (piece.color !== turn) return;
    if (dragSessionRef.current) return;

    e.preventDefault();
    dragSessionRef.current = {
      pointerId: e.pointerId,
      from: sq,
      piece,
      startX: e.clientX,
      startY: e.clientY,
      clientX: e.clientX,
      clientY: e.clientY,
      active: false,
    };
    setDragVisual({ from: sq, piece, active: false });
  };
  const handlePiecePointerDown = useCallback((e: React.PointerEvent, sq: string, piece: BoardPiece) => {
    handlePiecePointerDownImplRef.current(e, sq, piece);
  }, []);

  const handleSquareRightDown = useCallback((e: React.MouseEvent, sq: string) => {
    if (!isEditorMode) {
      rightDragRef.current = { from: sq, color: getAnnotationColor(e) };
    }
  }, [isEditorMode]);

  const handleSquareRightUp = useCallback((e: React.MouseEvent, sq: string) => {
    if (!rightDragRef.current || isEditorMode) return;
    const start = rightDragRef.current;
    rightDragRef.current = null;
    if (start.from === sq) {
      setUserSquares((prev) => {
        const idx = prev.findIndex((x) => x.square === sq);
        if (idx >= 0) {
          if (prev[idx].color === start.color) {
            return prev.filter((_, i) => i !== idx);
          }
          return prev.map((x, i) => (i === idx ? { square: sq, color: start.color } : x));
        }
        return [...prev, { square: sq, color: start.color }];
      });
    } else {
      setUserArrows((prev) => {
        const idx = prev.findIndex((a) => a.from === start.from && a.to === sq);
        if (idx >= 0) {
          if (prev[idx].color === start.color) {
            return prev.filter((_, i) => i !== idx);
          }
          return prev.map((a, i) =>
            i === idx ? { from: start.from, to: sq, color: start.color } : a
          );
        }
        return [...prev, { from: start.from, to: sq, color: start.color }];
      });
    }
  }, [isEditorMode]);

  const userSquaresMap = useMemo(() => {
    const map = new Map<string, AnnotationColor>();
    for (const item of userSquares) map.set(item.square, item.color);
    return map;
  }, [userSquares]);

  // Numbered Candidate Arrow System (strict FEN match, zero flicker, uniform #86D638 color)
  // Cached reply-arrow legality validation avoids constructing new Chess(fen) on every depth tick!
  const arrows = useMemo(() => {
    if (!showArrows || isEditorMode || isPreviewing || engineLines.length === 0) return [];
    // Strict freshness check: never draw stale arrows from a previous FEN
    if (engineLinesFen && engineLinesFen !== fen) return [];

    const isLegalUci = (uci: string) => {
      if (!uci || uci.length < 4) return false;
      const targets = legalMovesBySquare.get(uci.slice(0, 2));
      return Boolean(targets?.has(uci.slice(2, 4)));
    };

    const sortedLines =
      engineLines.length > 1
        ? [...engineLines].sort((a, b) => a.multipv - b.multipv)
        : engineLines;
    const seenMoves = new Set<string>();
    const list: { from: string; to: string; kind: 1 | 2 | 3 | 4; label?: string }[] = [];

    for (let idx = 0; idx < Math.min(3, sortedLines.length); idx++) {
      const line = sortedLines[idx];
      if (!line?.bestMoveUci || !isLegalUci(line.bestMoveUci)) continue;
      const from = line.bestMoveUci.slice(0, 2);
      const to = line.bestMoveUci.slice(2, 4);
      const key = `${from}-${to}`;
      if (seenMoves.has(key)) continue;
      seenMoves.add(key);
      const kind = (idx + 1) as 1 | 2 | 3;
      list.push({ from, to, kind, label: String(kind) });
    }

    // Subtle dashed reply arrow after #1 best move (validated at most once per unique move pair)
    const top = sortedLines[0];
    const replyCandidate = opponentReplyUci || top?.pvUci?.[1];
    if (top?.bestMoveUci && replyCandidate && replyCandidate.length >= 4 && isLegalUci(top.bestMoveUci)) {
      const rf = replyCandidate.slice(0, 2);
      const rt = replyCandidate.slice(2, 4);
      if (!seenMoves.has(`${rf}-${rt}`)) {
        const cacheKey = `${fen}|${top.bestMoveUci}|${replyCandidate}`;
        let validReply = replyValidCacheRef.current.get(cacheKey);
        if (validReply === undefined) {
          validReply = false;
          try {
            const afterTop = new Chess(fen);
            const moved = afterTop.move({
              from: top.bestMoveUci.slice(0, 2),
              to: top.bestMoveUci.slice(2, 4),
              promotion: top.bestMoveUci.length > 4 ? (top.bestMoveUci[4] as PieceType) : undefined,
            });
            if (moved) {
              const rPromo = replyCandidate.length > 4 ? (replyCandidate[4] as PieceType) : undefined;
              validReply = Boolean(afterTop.move({ from: rf, to: rt, promotion: rPromo }));
            }
          } catch {
            validReply = false;
          }
          const cache = replyValidCacheRef.current;
          if (cache.size >= 64) {
            const oldest = cache.keys().next().value;
            if (oldest) cache.delete(oldest);
          }
          cache.set(cacheKey, validReply);
        }
        if (validReply) {
          seenMoves.add(`${rf}-${rt}`);
          list.push({ from: rf, to: rt, kind: 4 });
        }
      }
    }

    return list;
  }, [showArrows, isEditorMode, isPreviewing, engineLines, engineLinesFen, fen, opponentReplyUci, legalMovesBySquare]);

  return (
    <div
      className={`relative select-none rounded-xl wood-frame p-2 ${
        animationSpeedMs > 0 ? 'transition-[width,height] duration-150' : ''
      } theme-${boardTheme} ${
        isPreviewing ? 'ring-2 ring-[#7FA6B8]/80' : ''
      }`}
      style={{ width: `${boardSizePx}px`, height: `${boardSizePx}px` }}
    >
      <ChessPieceDefs />
      <div
        ref={boardRef}
        onContextMenu={(e) => e.preventDefault()}
        onMouseLeave={() => {
          rightDragRef.current = null;
        }}
        className="relative w-full h-full rounded-[4px] overflow-hidden border border-black/30 grid grid-cols-8 grid-rows-8"
        style={{ touchAction: isEditorMode ? 'auto' : 'none' }}
      >
        {orderedRanks.map((rank, rIdx) =>
          orderedFiles.map((file, cIdx) => {
            const sq = `${file}${rank}` as Square;
            const glideEntry = moveVisuals.glides.get(sq);
            const ghostHere =
              moveVisuals.capturedGhost && moveVisuals.capturedGhost.square === sq
                ? moveVisuals.capturedGhost
                : null;
            const isLegal = showLegalMoves && legalTargets.has(sq);
            const badgeClass =
              lastMove &&
              lastMove.to === sq &&
              lastMoveClassification &&
              !isPreviewing &&
              !isEditorMode
                ? lastMoveClassification
                : null;

            return (
              <BoardSquare
                key={sq}
                sq={sq}
                file={file}
                rank={rank}
                isLight={isLightSquare(file, rank)}
                showRankCoord={showCoordinates && cIdx === 0}
                showFileCoord={showCoordinates && rIdx === 7}
                piece={piecesMap.get(sq)}
                pieceStyle={pieceStyle}
                turn={turn}
                isEditorMode={isEditorMode}
                editorBrush={editorBrush}
                isSelected={selectedSquare === sq}
                isLastMove={Boolean(lastMove && (lastMove.from === sq || lastMove.to === sq))}
                isLegal={isLegal}
                isHovered={Boolean(dragVisual?.active && hoverSquare === sq && isLegal)}
                isCheckedKing={checkedKingSquare === sq}
                isDraggedSource={Boolean(dragVisual?.active && dragVisual.from === sq)}
                userMarkColor={userSquaresMap.get(sq)}
                glideKey={glideEntry?.key}
                glideDxPx={glideEntry?.dxPx ?? 0}
                glideDyPx={glideEntry?.dyPx ?? 0}
                animationSpeedMs={animationSpeedMs}
                ghostPiece={ghostHere?.piece ?? null}
                ghostKey={ghostHere?.key}
                landingKey={
                  moveVisuals.landingKey && moveVisuals.landingKey.square === sq
                    ? moveVisuals.landingKey.key
                    : undefined
                }
                classification={badgeClass}
                onSquareClick={handleSquareClick}
                onSquareRightDown={handleSquareRightDown}
                onSquareRightUp={handleSquareRightUp}
                onPiecePointerDown={handlePiecePointerDown}
              />
            );
          })
        )}

        {/* Uniform #86D638 Candidate Arrows — Pure inline polygon arrowheads (visible in ALL modes & mobile WebKit) */}
        {arrows.length > 0 && (
          <svg
            viewBox="0 0 800 800"
            className="absolute inset-0 w-full h-full pointer-events-none"
            style={{ zIndex: 30, overflow: 'visible' }}
            aria-hidden="true"
            data-arrow-layer="engine"
          >
            {(() => {
              const sorted = [...arrows].sort((a, b) => b.kind - a.kind);
              const badgePositions: { x: number; y: number }[] = [];

              return sorted.map((arrow) => {
                const start = squareCenterSvg(arrow.from, orientation);
                const end = squareCenterSvg(arrow.to, orientation);
                const dx = end.x - start.x;
                const dy = end.y - start.y;
                const strokeWidth = arrow.kind === 1 ? 15 : arrow.kind === 2 ? 12 : arrow.kind === 3 ? 10 : 8;
                const headLength = arrow.kind === 1 ? 36 : arrow.kind === 2 ? 32 : arrow.kind === 3 ? 28 : 24;
                const headWidth = arrow.kind === 1 ? 38 : arrow.kind === 2 ? 33 : arrow.kind === 3 ? 29 : 24;
                const geom = computeArrowGeometry(start.x, start.y, end.x, end.y, {
                  startOffset: 16,
                  endOffset: 10,
                  headLength,
                  headWidth,
                });
                if (!geom) return null;

                // All engine arrows share the exact #86D638 color of #1 so rank swaps never flicker
                const strokeColor = '#86D638';
                const opacity = arrow.kind === 4 ? 0.68 : 0.94;
                const dash = arrow.kind === 4 ? '16 14' : undefined;

                // Overlap-safe badge placement along arrow shaft
                let bx = start.x + dx * 0.48;
                let by = start.y + dy * 0.48;
                if (arrow.label) {
                  const candidatesT = [0.46, 0.72, 0.28, 0.62, 0.36];
                  for (const t of candidatesT) {
                    const cx = start.x + dx * t;
                    const cy = start.y + dy * t;
                    const collides = badgePositions.some((p) => Math.hypot(p.x - cx, p.y - cy) < 44);
                    if (!collides) {
                      bx = cx;
                      by = cy;
                      break;
                    }
                  }
                  badgePositions.push({ x: bx, y: by });
                }

                return (
                  <g key={`eng-arrow-${arrow.kind}`} opacity={opacity}>
                    <line
                      x1={geom.x1}
                      y1={geom.y1}
                      x2={geom.x2}
                      y2={geom.y2}
                      stroke={strokeColor}
                      strokeWidth={strokeWidth}
                      strokeDasharray={dash}
                      strokeLinecap={arrow.kind === 4 ? 'butt' : 'round'}
                    />
                    <polygon points={geom.headPoints} fill={strokeColor} />
                    {arrow.label && (
                      <g transform={`translate(${bx}, ${by})`}>
                        <circle
                          r={arrow.kind === 1 ? 20 : arrow.kind === 2 ? 18 : 17}
                          fill={strokeColor}
                          stroke="#14120E"
                          strokeWidth="3.5"
                        />
                        <text
                          textAnchor="middle"
                          dominantBaseline="central"
                          fill="#0E1408"
                          fontSize={arrow.kind === 1 ? 24 : arrow.kind === 2 ? 21 : 19}
                          fontWeight="900"
                          fontFamily="ui-sans-serif, system-ui, sans-serif"
                        >
                          {arrow.label}
                        </text>
                      </g>
                    )}
                  </g>
                );
              });
            })()}
          </svg>
        )}

        {/* User Right-Click Drawn Annotation Arrows — Pure inline polygon arrowheads */}
        {userArrows.length > 0 && (
          <svg
            viewBox="0 0 800 800"
            className="absolute inset-0 w-full h-full pointer-events-none"
            style={{ zIndex: 32, overflow: 'visible' }}
            aria-hidden="true"
            data-arrow-layer="user"
          >
            {userArrows.map((ua) => {
              const s = squareCenterSvg(ua.from, orientation);
              const e = squareCenterSvg(ua.to, orientation);
              const geom = computeArrowGeometry(s.x, s.y, e.x, e.y, {
                startOffset: 16,
                endOffset: 10,
                headLength: 34,
                headWidth: 36,
              });
              if (!geom) return null;
              const fill = ANNOTATION_HEX[ua.color].arrow;
              return (
                <g key={`ua-${ua.from}-${ua.to}-${ua.color}`} opacity={0.88}>
                  <line
                    x1={geom.x1}
                    y1={geom.y1}
                    x2={geom.x2}
                    y2={geom.y2}
                    stroke={fill}
                    strokeWidth={13}
                    strokeLinecap="round"
                  />
                  <polygon points={geom.headPoints} fill={fill} />
                </g>
              );
            })}
          </svg>
        )}

        {promotionPending && (
          <div className="absolute inset-0 bg-black/72 flex items-center justify-center z-40">
            <div className="bg-[#22201C] border border-[#D4A84F]/40 rounded-xl p-4 shadow-2xl">
              <p className="text-xs font-medium text-[#D6CEC0] text-center mb-3">
                Choose promotion piece
              </p>
              <div className="flex items-center gap-2">
                {(['q', 'r', 'b', 'n'] as PieceType[]).map((promo) => (
                  <button
                    key={promo}
                    type="button"
                    onClick={() => {
                      const { from, to } = promotionPending;
                      setPromotionPending(null);
                      onMove(from, to, promo);
                    }}
                    className="w-14 h-14 rounded-lg bg-[#2D2A24] hover:bg-[#3A352C] border border-white/10 hover:border-[#D4A84F]/60 flex items-center justify-center transition-colors cursor-pointer"
                    aria-label={`Promote to ${promo}`}
                  >
                    <ChessPiece
                      type={promo}
                      color={promotionPending.color}
                      pieceStyle={pieceStyle}
                      className="w-11 h-11"
                      useSharedDefs
                    />
                  </button>
                ))}
              </div>
              <button
                type="button"
                onClick={() => setPromotionPending(null)}
                className="mt-3 w-full py-1.5 text-xs text-[#A89F91] hover:text-[#F2EDE4] transition-colors cursor-pointer"
              >
                Cancel
              </button>
            </div>
          </div>
        )}
      </div>

      {dragVisual?.active && (
        <div
          ref={dragGhostRef}
          className="fixed pointer-events-none z-50 will-change-transform"
          style={{
            left: 0,
            top: 0,
            width: `${squareSize}px`,
            height: `${squareSize}px`,
            transform: dragSessionRef.current
              ? `translate3d(${dragSessionRef.current.clientX - squareSize / 2}px, ${
                  dragSessionRef.current.clientY - squareSize / 2
                }px, 0) scale(1.12)`
              : 'translate3d(-999px, -999px, 0)',
          }}
        >
          <ChessPiece
            type={dragVisual.piece.type}
            color={dragVisual.piece.color}
            pieceStyle={pieceStyle}
            useSharedDefs
          />
        </div>
      )}
    </div>
  );
});
