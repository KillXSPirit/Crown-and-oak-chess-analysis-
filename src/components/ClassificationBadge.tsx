import React from 'react';
import type { MoveClassification } from '../types/chess';
import { CLASSIFICATION_META } from '../utils/gameReview';

interface ClassificationIconProps {
  classification: MoveClassification;
  size?: number;
  className?: string;
  /** When true, renders high-contrast dark/white ink meant to sit INSIDE a solid colored medallion */
  inverted?: boolean;
}

/**
 * Custom jewel-grade chess classification artwork (beveled leather Book tome,
 * multifaceted Brilliant !! gem glyph, Great ! crest, Crowned Best star,
 * Sharp/Tricky !? bolt, Hazard Mistake ?, Shattered Blunder ??, Missed Target X).
 */
export const ClassificationIcon: React.FC<ClassificationIconProps> = ({
  classification,
  size = 16,
  className = '',
  inverted = false,
}) => {
  const metaColor = CLASSIFICATION_META[classification]?.color ?? '#D4A84F';
  const fill = inverted ? '#14120F' : metaColor;

  switch (classification) {
    case 'book':
      // Ornate gold-clasped opening tome with bookmark ribbon
      return (
        <svg width={size} height={size} viewBox="0 0 24 24" className={className} aria-hidden="true">
          <path
            d="M4.5 3.6C4.5 2.3 5.6 1.2 6.9 1.2H18.4A1.5 1.5 0 0 1 19.9 2.7V18.8A1.4 1.4 0 0 1 18.5 20.2H6.9A2.4 2.4 0 0 0 4.5 22.6V3.6Z"
            fill={inverted ? '#2A1B0A' : metaColor}
          />
          <path
            d="M4.5 19A2.6 2.6 0 0 1 7.1 16.4H19.9V20.4A2 2 0 0 1 17.9 22.4H7.1A2.6 2.6 0 0 1 4.5 19Z"
            fill={inverted ? '#FFF6E6' : '#F6F0E4'}
          />
          <path d="M14.2 18.4V23.4L15.8 22.2L17.4 23.4V18.4Z" fill="#E84B4B" />
          <rect x="7.8" y="4.8" width="9.2" height="2.4" rx="1.1" fill={inverted ? '#F7D28B' : '#18140F'} />
          <rect x="7.8" y="8.8" width="6.4" height="2" rx="1" fill={inverted ? '#F7D28B' : '#18140F'} fillOpacity={0.9} />
          <circle cx="15.8" cy="12.8" r="1.4" fill={inverted ? '#F7D28B' : '#18140F'} />
        </svg>
      );

    case 'brilliant':
      // Gleaming cyan diamond-cut !! icon with micro glint
      return (
        <svg width={size} height={size} viewBox="0 0 24 24" className={className} aria-hidden="true">
          <g fill={inverted ? '#042220' : metaColor}>
            <path d="M6.4 3.2C6.4 2.4 7 1.8 7.8 1.8H9.2C10 1.8 10.6 2.4 10.6 3.2L9.8 14.2C9.7 14.9 9.1 15.4 8.5 15.4C7.9 15.4 7.3 14.9 7.2 14.2L6.4 3.2Z" />
            <circle cx="8.5" cy="19.3" r="2.25" />
            <path d="M13.6 3.2C13.6 2.4 14.2 1.8 15 1.8H16.4C17.2 1.8 17.8 2.4 17.8 3.2L17 14.2C16.9 14.9 16.3 15.4 15.7 15.4C15.1 15.4 14.5 14.9 14.4 14.2L13.6 3.2Z" />
            <circle cx="15.7" cy="19.3" r="2.25" />
          </g>
          <path d="M19.8 2.5L20.5 4.3L22.3 5L20.5 5.7L19.8 7.5L19.1 5.7L17.3 5L19.1 4.3Z" fill={inverted ? '#FFFFFF' : '#8CF5EC'} />
        </svg>
      );

    case 'great':
      // Bold beveled ! crest with dynamic flare
      return (
        <svg width={size} height={size} viewBox="0 0 24 24" className={className} aria-hidden="true">
          <g fill={inverted ? '#08172B' : metaColor}>
            <path d="M9.1 3.4C9.1 2.4 9.9 1.7 10.9 1.7H13.1C14.1 1.7 14.9 2.4 14.9 3.4L14 14.4C13.9 15.2 13.2 15.8 12.4 15.8H11.6C10.8 15.8 10.1 15.2 10 14.4L9.1 3.4Z" />
            <circle cx="12" cy="19.6" r="2.5" />
          </g>
          <path d="M4.5 5.2L6.2 6.1L4.5 7L3.6 8.7L2.7 7L1 6.1L2.7 5.2L3.6 3.5Z" fill={inverted ? '#FFFFFF' : '#7BC4FF'} />
        </svg>
      );

    case 'best':
      // Sculpted championship 5-point star with inner crown facet
      return (
        <svg width={size} height={size} viewBox="0 0 24 24" className={className} aria-hidden="true">
          <path
            d="M12 1.4l3.15 6.38 7.05 1.03-5.1 4.97 1.2 7.02L12 17.48 5.7 20.8l1.2-7.02-5.1-4.97 7.05-1.03L12 1.4z"
            fill={inverted ? '#231702' : metaColor}
          />
          <path
            d="M12 5.4l1.55 3.15 3.48.51-2.52 2.46.59 3.46L12 13.34l-3.1 1.64.59-3.46L6.97 9.06l3.48-.51L12 5.4z"
            fill={inverted ? '#FFF5C4' : '#FFF7D6'}
            fillOpacity={0.35}
          />
        </svg>
      );

    case 'excellent':
      // Crisp double-beveled emerald checkmark
      return (
        <svg width={size} height={size} viewBox="0 0 24 24" className={className} aria-hidden="true">
          <path
            d="M3.6 12.7l5.2 5.3L20.4 5.8"
            fill="none"
            stroke={inverted ? '#061F10' : metaColor}
            strokeWidth="4.2"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <path
            d="M3.6 12.7l5.2 5.3L20.4 5.8"
            fill="none"
            stroke={inverted ? '#A7F3D0' : '#A7F3D0'}
            strokeOpacity={0.35}
            strokeWidth="1.2"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      );

    case 'strong_tactical':
      // Razor tactical lightning strike
      return (
        <svg width={size} height={size} viewBox="0 0 24 24" className={className} aria-hidden="true">
          <path
            d="M13.8 1.5L3.5 13.5h6.9L8.9 22.5l11.6-12h-7l.3-9z"
            fill={inverted ? '#14120E' : metaColor}
          />
        </svg>
      );

    case 'good':
      // Clean solid check emblem
      return (
        <svg width={size} height={size} viewBox="0 0 24 24" className={className} aria-hidden="true">
          <path
            d="M4.6 12.6l4.7 4.7L19.6 6.8"
            fill="none"
            stroke={inverted ? '#0C200E' : metaColor}
            strokeWidth="3.8"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      );

    case 'interesting':
      // High-impact Tricky / Sharp !? glyph
      return (
        <svg width={size} height={size} viewBox="0 0 24 24" className={className} aria-hidden="true">
          <text
            x="12"
            y="12.5"
            textAnchor="middle"
            dominantBaseline="central"
            fill={inverted ? '#1E1101' : metaColor}
            fontSize="19"
            fontWeight="900"
            fontFamily="ui-sans-serif, system-ui, -apple-system, sans-serif"
            letterSpacing="-1.2"
          >
            !?
          </text>
        </svg>
      );

    case 'dubious':
    case 'inaccuracy':
      return (
        <svg width={size} height={size} viewBox="0 0 24 24" className={className} aria-hidden="true">
          <text
            x="12"
            y="12.5"
            textAnchor="middle"
            dominantBaseline="central"
            fill={inverted ? '#1E1502' : metaColor}
            fontSize="18.5"
            fontWeight="900"
            fontFamily="ui-sans-serif, system-ui, -apple-system, sans-serif"
            letterSpacing="-1"
          >
            ?!
          </text>
        </svg>
      );

    case 'mistake':
      return (
        <svg width={size} height={size} viewBox="0 0 24 24" className={className} aria-hidden="true">
          <text
            x="12"
            y="12.5"
            textAnchor="middle"
            dominantBaseline="central"
            fill={inverted ? '#FFFFFF' : metaColor}
            fontSize="21.5"
            fontWeight="900"
            fontFamily="ui-sans-serif, system-ui, -apple-system, sans-serif"
          >
            ?
          </text>
        </svg>
      );

    case 'blunder':
      // Bold high-impact crimson ?? emblem
      return (
        <svg width={size} height={size} viewBox="0 0 24 24" className={className} aria-hidden="true">
          <text
            x="12"
            y="12.6"
            textAnchor="middle"
            dominantBaseline="central"
            fill={inverted ? '#FFFFFF' : metaColor}
            fontSize="18.5"
            fontWeight="900"
            fontFamily="ui-sans-serif, system-ui, -apple-system, sans-serif"
            letterSpacing="-1.6"
          >
            ??
          </text>
        </svg>
      );

    case 'missed_win':
    case 'missed_mate':
      // Crisp crossed missed-target X
      return (
        <svg width={size} height={size} viewBox="0 0 24 24" className={className} aria-hidden="true">
          <path
            d="M6 6l12 12M18 6L6 18"
            fill="none"
            stroke={inverted ? '#FFFFFF' : metaColor}
            strokeWidth="4"
            strokeLinecap="round"
          />
        </svg>
      );

    case 'only_move':
      return (
        <svg width={size} height={size} viewBox="0 0 24 24" className={className} aria-hidden="true">
          <rect
            x="5.5"
            y="5.5"
            width="13"
            height="13"
            rx="2.5"
            fill="none"
            stroke={fill}
            strokeWidth="3"
          />
        </svg>
      );

    case 'forced':
      return (
        <svg width={size} height={size} viewBox="0 0 24 24" className={className} aria-hidden="true">
          <path
            d="M5 12h12m0 0l-4.5-4.5M17 12l-4.5 4.5"
            fill="none"
            stroke={fill}
            strokeWidth="3"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      );

    case 'drawing_move':
      return (
        <svg width={size} height={size} viewBox="0 0 24 24" className={className} aria-hidden="true">
          <path d="M5.5 9.5h13M5.5 14.5h13" stroke={fill} strokeWidth="3" strokeLinecap="round" />
        </svg>
      );

    case 'game_changing':
      return (
        <svg width={size} height={size} viewBox="0 0 24 24" className={className} aria-hidden="true">
          <path
            d="M8 6v12m0-12L5 9m3-3l3 3M16 18V6m0 12l-3-3m3 3l3-3"
            fill="none"
            stroke={fill}
            strokeWidth="2.6"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      );

    case 'neutral':
      return (
        <svg width={size} height={size} viewBox="0 0 24 24" className={className} aria-hidden="true">
          <circle cx="12" cy="12" r="5" fill={fill} />
        </svg>
      );

    case 'uncertain':
    default:
      return (
        <svg width={size} height={size} viewBox="0 0 24 24" className={className} aria-hidden="true">
          <text
            x="12"
            y="13"
            textAnchor="middle"
            dominantBaseline="central"
            fill={fill}
            fontSize="16"
            fontWeight="800"
            fontFamily="ui-sans-serif, system-ui, -apple-system, sans-serif"
          >
            ?
          </text>
        </svg>
      );
  }
};

interface ClassificationBadgeProps {
  classification: MoveClassification;
  compact?: boolean;
  showSymbol?: boolean;
}

export const ClassificationBadge: React.FC<ClassificationBadgeProps> = ({
  classification,
  compact = false,
  showSymbol = true,
}) => {
  const meta = CLASSIFICATION_META[classification];
  if (!meta) return null;

  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-md font-semibold whitespace-nowrap ${
        compact ? 'px-1.5 py-0.5 text-[11px]' : 'px-2 py-0.5 text-xs'
      }`}
      style={{
        backgroundColor: meta.bgTint,
        color: meta.color,
        border: `1px solid ${meta.color}66`,
      }}
      title={meta.description}
    >
      <span
        className="inline-flex items-center justify-center rounded-full shrink-0 border-2 border-[#12100C] ring-1 ring-white/35 ring-inset"
        style={{
          width: compact ? 20 : 23,
          height: compact ? 20 : 23,
          background: `radial-gradient(circle at 30% 25%, #FFFFFF55 0%, ${meta.color} 52%, ${meta.color} 100%)`,
          boxShadow: `0 2px 8px rgba(0,0,0,0.55), 0 0 8px ${meta.color}44`,
        }}
      >
        <ClassificationIcon classification={classification} size={compact ? 14 : 16} inverted />
      </span>
      <span>{compact ? meta.shortLabel : meta.label}</span>
      {showSymbol && <span className="font-mono-tabular opacity-85 text-[10px]">{meta.symbol}</span>}
    </span>
  );
};
