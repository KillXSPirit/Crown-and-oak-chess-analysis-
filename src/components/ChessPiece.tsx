import React, { useId } from 'react';
import type { PieceColor, PieceStyleId, PieceType } from '../types/chess';

interface ChessPieceProps {
  type: PieceType;
  color: PieceColor;
  pieceStyle?: PieceStyleId;
  className?: string;
  /** When true, references document-level gradients from <ChessPieceDefs /> instead of cloning <defs> per piece. */
  useSharedDefs?: boolean;
}

/**
 * Mount once per board/document to share Staunton & Classic SVG linearGradients across all 32 pieces,
 * eliminating redundant <defs> painting and gradient recompilation on every move/hover.
 */
export const ChessPieceDefs: React.FC = React.memo(() => (
  <svg width="0" height="0" className="absolute pointer-events-none" aria-hidden="true">
    <defs>
      <linearGradient id="cp-grad-staunton-w" x1="0%" y1="0%" x2="100%" y2="100%">
        <stop offset="0%" style={{ stopColor: 'var(--piece-w-top, #FAF4E6)' }} />
        <stop offset="100%" style={{ stopColor: 'var(--piece-w-bottom, #D8CEB8)' }} />
      </linearGradient>
      <linearGradient id="cp-grad-staunton-b" x1="0%" y1="0%" x2="100%" y2="100%">
        <stop offset="0%" style={{ stopColor: 'var(--piece-b-top, #342D28)' }} />
        <stop offset="100%" style={{ stopColor: 'var(--piece-b-bottom, #1A1613)' }} />
      </linearGradient>
      <linearGradient id="cp-grad-classic-w" x1="0%" y1="0%" x2="100%" y2="100%">
        <stop offset="0%" stopColor="#FFF6DF" />
        <stop offset="100%" stopColor="#DFC597" />
      </linearGradient>
      <linearGradient id="cp-grad-classic-b" x1="0%" y1="0%" x2="100%" y2="100%">
        <stop offset="0%" stopColor="#4B3A2E" />
        <stop offset="100%" stopColor="#1A130D" />
      </linearGradient>
    </defs>
  </svg>
));

export const ChessPiece: React.FC<ChessPieceProps> = React.memo(({
  type,
  color,
  pieceStyle = 'staunton',
  className = 'w-full h-full',
  useSharedDefs = false,
}) => {
  const uid = useId().replace(/:/g, '');
  const isWhite = color === 'w';
  const isClassic = pieceStyle === 'classic';
  const isMinimal = pieceStyle === 'minimal';
  const gradId = useSharedDefs
    ? `cp-grad-${isClassic ? 'classic' : 'staunton'}-${isWhite ? 'w' : 'b'}`
    : `cp-grad-${uid}`;
  const fill = isMinimal
    ? isWhite
      ? '#F6F4EE'
      : '#232220'
    : `url(#${gradId})`;
  const stroke = isWhite
    ? isClassic
      ? '#1E160F'
      : isMinimal
        ? '#3E3B35'
        : 'var(--piece-w-stroke, #241C16)'
    : isClassic
      ? '#090705'
      : isMinimal
        ? '#141312'
        : 'var(--piece-b-stroke, #0E0B0A)';
  const detailStroke = isMinimal
    ? 'transparent'
    : isWhite
      ? isClassic
        ? '#1E160F'
        : 'var(--piece-w-detail, #241C16)'
      : isClassic
        ? '#E7D5AE'
        : 'var(--piece-b-detail, #D9CCB4)';
  const strokeWidthClass = isClassic
    ? '[&_path]:stroke-[1.95] [&_circle]:stroke-[1.95]'
    : isMinimal
      ? '[&_path]:stroke-[1.15] [&_circle]:stroke-[1.15]'
      : '';

  return (
    <svg
      viewBox="0 0 45 45"
      className={`${className}${strokeWidthClass ? ` ${strokeWidthClass}` : ''}`}
      aria-label={`${isWhite ? 'White' : 'Black'} ${type}`}
    >
      {!isMinimal && !useSharedDefs && (
        <defs>
          <linearGradient id={gradId} x1="0%" y1="0%" x2="100%" y2="100%">
            <stop
              offset="0%"
              style={{
                stopColor: isWhite
                  ? isClassic
                    ? '#FFF6DF'
                    : 'var(--piece-w-top, #FAF4E6)'
                  : isClassic
                    ? '#4B3A2E'
                    : 'var(--piece-b-top, #342D28)',
              }}
            />
            <stop
              offset="100%"
              style={{
                stopColor: isWhite
                  ? isClassic
                    ? '#DFC597'
                    : 'var(--piece-w-bottom, #D8CEB8)'
                  : isClassic
                    ? '#1A130D'
                    : 'var(--piece-b-bottom, #1A1613)',
              }}
            />
          </linearGradient>
        </defs>
      )}
      {type === 'p' && (
        <g>
          <path
            d="M 22.5,9 C 19.5,9 17.5,11.2 17.5,14 C 17.5,15.8 18.4,17.3 19.8,18.2 C 17.3,19.4 15.6,21.8 15.6,24.6 C 15.6,26.9 16.7,28.8 18.4,30 C 15.2,31.2 13,34.4 13,38.5 L 32,38.5 C 32,34.4 29.8,31.2 26.6,30 C 28.3,28.8 29.4,26.9 29.4,24.6 C 29.4,21.8 27.7,19.4 25.2,18.2 C 26.6,17.3 27.5,15.8 27.5,14 C 27.5,11.2 25.5,9 22.5,9 Z"
            fill={fill}
            stroke={stroke}
            strokeWidth="1.6"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <path
            d="M 11.5,38.5 L 33.5,38.5 L 33.5,41 L 11.5,41 Z"
            fill={fill}
            stroke={stroke}
            strokeWidth="1.6"
            strokeLinejoin="round"
          />
          <path
            d="M 17.5,30 L 27.5,30"
            fill="none"
            stroke={detailStroke}
            strokeWidth="1.2"
            strokeLinecap="round"
          />
        </g>
      )}

      {type === 'r' && (
        <g strokeLinecap="round" strokeLinejoin="round">
          <path
            d="M 9,39 L 36,39 L 36,36 L 9,36 Z"
            fill={fill}
            stroke={stroke}
            strokeWidth="1.6"
          />
          <path
            d="M 12,36 L 12,32 L 33,32 L 33,36 Z"
            fill={fill}
            stroke={stroke}
            strokeWidth="1.6"
          />
          <path
            d="M 14,32 L 14,16.5 L 31,16.5 L 31,32 Z"
            fill={fill}
            stroke={stroke}
            strokeWidth="1.6"
          />
          <path
            d="M 14,16.5 L 11,14 L 34,14 L 31,16.5 Z"
            fill={fill}
            stroke={stroke}
            strokeWidth="1.6"
          />
          <path
            d="M 11,14 L 11,9 L 15,9 L 15,11.5 L 20,11.5 L 20,9 L 25,9 L 25,11.5 L 30,11.5 L 30,9 L 34,9 L 34,14 Z"
            fill={fill}
            stroke={stroke}
            strokeWidth="1.6"
          />
          <path
            d="M 12.5,32 L 32.5,32 M 14.5,16.5 L 30.5,16.5"
            fill="none"
            stroke={detailStroke}
            strokeWidth="1.15"
          />
        </g>
      )}

      {type === 'n' && (
        <g strokeLinecap="round" strokeLinejoin="round">
          <path
            d="M 22,10 C 32.5,11 38.5,18 38,39 L 15,39 C 15,30 25,32.5 23,18"
            fill={fill}
            stroke={stroke}
            strokeWidth="1.6"
          />
          <path
            d="M 24,18 C 24.38,20.91 18.45,25.37 16,27 C 13,29 13.18,31.34 11,31 C 9.958,30.06 12.41,27.96 11,28 C 10,28 11.19,29.23 10,30 C 9,30 5.997,31 6,26 C 6,24 12,14 12,14 C 12,14 13.89,12.1 14,10.5 C 13.27,9.506 13.5,8.5 13.5,7.5 C 14.5,6.5 16.5,10 16.5,10 L 18.5,10 C 18.5,10 19.28,8.008 21,7 C 22,7 22,10 22,10"
            fill={fill}
            stroke={stroke}
            strokeWidth="1.6"
          />
          <path
            d="M 10,39 L 38,39 L 38,41.5 L 10,41.5 Z"
            fill={fill}
            stroke={stroke}
            strokeWidth="1.6"
          />
          <circle cx="15.5" cy="15.5" r="1.1" fill={detailStroke} />
          <path
            d="M 9.5,25.5 C 9.5,25.5 10.5,24.5 11.2,24.5"
            fill="none"
            stroke={detailStroke}
            strokeWidth="1.2"
          />
          {!isWhite && (
            <path
              d="M 24,11.5 C 31,13 35.5,19.5 35.5,37"
              fill="none"
              stroke={detailStroke}
              strokeWidth="1.1"
              opacity="0.7"
            />
          )}
        </g>
      )}

      {type === 'b' && (
        <g strokeLinecap="round" strokeLinejoin="round">
          <path
            d="M 9,36 C 12.39,35.03 19.11,36.43 22.5,34 C 25.89,36.43 32.61,35.03 36,36 C 36,36 37.65,36.54 39,38 C 38.32,38.97 37.35,38.99 36,38.5 C 32.61,37.53 25.89,38.96 22.5,37.5 C 19.11,38.96 12.39,37.53 9,38.5 C 7.646,38.99 6.677,38.97 6,38 C 7.354,36.06 9,36 9,36 Z"
            fill={fill}
            stroke={stroke}
            strokeWidth="1.6"
          />
          <path
            d="M 15,32 C 17.5,34.5 27.5,34.5 30,32 C 30.5,30.5 30,30 30,30 C 30,27.5 27.5,26 27.5,26 C 33,24.5 33.5,14.5 22.5,10.5 C 11.5,14.5 12,24.5 17.5,26 C 17.5,26 15,27.5 15,30 C 15,30 14.5,30.5 15,32 Z"
            fill={fill}
            stroke={stroke}
            strokeWidth="1.6"
          />
          <circle cx="22.5" cy="8" r="2.5" fill={fill} stroke={stroke} strokeWidth="1.6" />
          <path
            d="M 17.5,26 L 27.5,26 M 15,30 L 30,30 M 22.5,15.5 L 22.5,20.5 M 20,18 L 25,18"
            fill="none"
            stroke={detailStroke}
            strokeWidth="1.35"
          />
        </g>
      )}

      {type === 'q' && (
        <g strokeLinecap="round" strokeLinejoin="round">
          <circle cx="6" cy="12" r="2.2" fill={fill} stroke={stroke} strokeWidth="1.5" />
          <circle cx="14" cy="9" r="2.2" fill={fill} stroke={stroke} strokeWidth="1.5" />
          <circle cx="22.5" cy="8" r="2.2" fill={fill} stroke={stroke} strokeWidth="1.5" />
          <circle cx="31" cy="9" r="2.2" fill={fill} stroke={stroke} strokeWidth="1.5" />
          <circle cx="39" cy="12" r="2.2" fill={fill} stroke={stroke} strokeWidth="1.5" />
          <path
            d="M 9,26 C 17.5,24.5 30,24.5 36,26 L 38.5,13.5 L 31,25 L 30.7,10.9 L 25.5,24.5 L 22.5,10 L 19.5,24.5 L 14.3,10.9 L 14,25 L 6.5,13.5 L 9,26 Z"
            fill={fill}
            stroke={stroke}
            strokeWidth="1.6"
          />
          <path
            d="M 9,26 C 9,28 10.5,28 11.5,30 C 12.5,31.5 12.5,31 12,33.5 C 10.5,34.5 10.5,36 10.5,36 C 9,37.5 11,38.5 11,38.5 C 17.5,39.5 27.5,39.5 34,38.5 C 34,38.5 35.5,37.5 34,36 C 34,36 34.5,34.5 33,33.5 C 32.5,31 32.5,31.5 33.5,30 C 34.5,28 36,28 36,26 C 27.5,24.5 17.5,24.5 9,26 Z"
            fill={fill}
            stroke={stroke}
            strokeWidth="1.6"
          />
          <path
            d="M 11.5,30 C 15,29 30,29 33.5,30 M 12,33.5 C 18,32.5 27,32.5 33,33.5"
            fill="none"
            stroke={detailStroke}
            strokeWidth="1.2"
          />
        </g>
      )}

      {type === 'k' && (
        <g strokeLinecap="round" strokeLinejoin="round">
          <path
            d="M 22.5,11.63 L 22.5,6 M 20,8 L 25,8"
            fill="none"
            stroke={stroke}
            strokeWidth="1.8"
          />
          {!isWhite && (
            <path
              d="M 22.5,11.63 L 22.5,6 M 20,8 L 25,8"
              fill="none"
              stroke={detailStroke}
              strokeWidth="0.9"
              opacity="0.7"
            />
          )}
          <path
            d="M 22.5,25 C 22.5,25 27,17.5 25.5,14.5 C 25.5,14.5 24.5,12 22.5,12 C 20.5,12 19.5,14.5 19.5,14.5 C 18,17.5 22.5,25 22.5,25"
            fill={fill}
            stroke={stroke}
            strokeWidth="1.6"
          />
          <path
            d="M 11.5,37 C 17,40.5 27,40.5 32.5,37 L 32.5,30 C 32.5,30 41.5,25.5 38.5,19.5 C 34.5,13 25,16 22.5,23.5 L 22.5,27 L 22.5,23.5 C 19,16 9.5,13 6.5,19.5 C 3.5,25.5 11.5,29.5 11.5,29.5 L 11.5,37 Z"
            fill={fill}
            stroke={stroke}
            strokeWidth="1.6"
          />
          <path
            d="M 11.5,30 C 17,27 27,27 32.5,30 M 11.5,33.5 C 17,30.5 27,30.5 32.5,33.5 M 11.5,37 C 17,34 27,34 32.5,37"
            fill="none"
            stroke={detailStroke}
            strokeWidth="1.25"
          />
        </g>
      )}
    </svg>
  );
});
