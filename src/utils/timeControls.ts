import type { TimeControlId } from '../types/chess';

export interface TimeControlPreset {
  id: TimeControlId;
  label: string;
  shortLabel: string;
  category: 'Untimed' | 'Bullet' | 'Blitz' | 'Rapid' | 'Classical';
  baseMs: number;
  incrementMs: number;
}

export const TIME_CONTROL_PRESETS: TimeControlPreset[] = [
  { id: 'untimed', label: 'Untimed', shortLabel: '∞', category: 'Untimed', baseMs: 0, incrementMs: 0 },
  { id: 'bullet_1_0', label: '1 + 0 Bullet', shortLabel: '1+0', category: 'Bullet', baseMs: 60_000, incrementMs: 0 },
  { id: 'blitz_3_2', label: '3 + 2 Blitz', shortLabel: '3+2', category: 'Blitz', baseMs: 180_000, incrementMs: 2_000 },
  { id: 'blitz_5_0', label: '5 + 0 Blitz', shortLabel: '5+0', category: 'Blitz', baseMs: 300_000, incrementMs: 0 },
  { id: 'rapid_10_0', label: '10 + 0 Rapid', shortLabel: '10+0', category: 'Rapid', baseMs: 600_000, incrementMs: 0 },
  { id: 'classical_30_0', label: '30 + 0 Classical', shortLabel: '30+0', category: 'Classical', baseMs: 1_800_000, incrementMs: 0 },
];

export function getTimeControlPreset(id: TimeControlId): TimeControlPreset {
  return TIME_CONTROL_PRESETS.find((p) => p.id === id) ?? TIME_CONTROL_PRESETS[0];
}

export function buildCustomTimeControl(minutes: number, incrementSeconds: number): {
  baseMs: number;
  incrementMs: number;
  label: string;
} {
  const safeMin = Math.max(1, Math.min(180, Math.round(minutes)));
  const safeInc = Math.max(0, Math.min(60, Math.round(incrementSeconds)));
  return {
    baseMs: safeMin * 60_000,
    incrementMs: safeInc * 1_000,
    label: `${safeMin}+${safeInc}`,
  };
}

export function formatClockMs(ms: number): string {
  const clamped = Math.max(0, Math.floor(ms));
  const totalSeconds = Math.floor(clamped / 1000);
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;

  if (clamped < 10_000) {
    const tenths = Math.floor((clamped % 1000) / 100);
    return `${minutes}:${String(seconds).padStart(2, '0')}.${tenths}`;
  }
  if (hours > 0) {
    return `${hours}:${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
  }
  return `${minutes}:${String(seconds).padStart(2, '0')}`;
}
