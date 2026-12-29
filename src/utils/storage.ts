import type {
  AnalysisHistoryItem,
  AppSettings,
  FavoritePosition,
  PlayerProfile,
  PuzzleProgress,
  RepertoireLine,
  SavedGame,
} from '../types/chess';
import { createDefaultPlayerProfile, createEmptyRatingBucket } from './ratings';

const KEYS = {
  settings: 'crown_oak_settings_v2',
  games: 'crown_oak_games_v1',
  repertoire: 'crown_oak_repertoire_v1',
  puzzles: 'crown_oak_puzzles_v1',
  favorites: 'crown_oak_favorites_v1',
  history: 'crown_oak_history_v1',
  favoriteOpenings: 'crown_oak_fav_openings_v1',
  profile: 'crown_oak_profile_v1',
} as const;

function safeGet<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function safeSet<T>(key: string, val: T): void {
  try {
    localStorage.setItem(key, JSON.stringify(val));
  } catch {
    // ignore storage quota errors gracefully
  }
}

export function loadSettings(defaults: AppSettings): AppSettings {
  return { ...defaults, ...safeGet<Partial<AppSettings>>(KEYS.settings, {}) };
}
export function saveSettings(settings: AppSettings): void {
  safeSet(KEYS.settings, settings);
}

export function loadSavedGames(): SavedGame[] {
  return safeGet<SavedGame[]>(KEYS.games, []);
}
export function saveGames(games: SavedGame[]): void {
  safeSet(KEYS.games, games.slice(0, 200));
}

export function loadRepertoire(): RepertoireLine[] {
  return safeGet<RepertoireLine[]>(KEYS.repertoire, []);
}
export function saveRepertoire(lines: RepertoireLine[]): void {
  safeSet(KEYS.repertoire, lines);
}

export const DEFAULT_PUZZLE_PROGRESS: PuzzleProgress = {
  rating: 1200,
  solvedIds: [],
  failedIds: [],
  savedIds: [],
  streak: 0,
  bestStreak: 0,
  lastAttemptDate: '',
  themeStats: {},
  recentSolves: [],
};

export function loadPuzzleProgress(): PuzzleProgress {
  return { ...DEFAULT_PUZZLE_PROGRESS, ...safeGet<Partial<PuzzleProgress>>(KEYS.puzzles, {}) };
}
export function savePuzzleProgress(progress: PuzzleProgress): void {
  safeSet(KEYS.puzzles, progress);
}

export function loadFavoritePositions(): FavoritePosition[] {
  return safeGet<FavoritePosition[]>(KEYS.favorites, []);
}
export function saveFavoritePositions(items: FavoritePosition[]): void {
  safeSet(KEYS.favorites, items.slice(0, 100));
}

export function loadAnalysisHistory(): AnalysisHistoryItem[] {
  return safeGet<AnalysisHistoryItem[]>(KEYS.history, []);
}
export function saveAnalysisHistory(items: AnalysisHistoryItem[]): void {
  safeSet(KEYS.history, items.slice(0, 50));
}

export function loadFavoriteOpenings(): string[] {
  return safeGet<string[]>(KEYS.favoriteOpenings, []);
}
export function saveFavoriteOpenings(ids: string[]): void {
  safeSet(KEYS.favoriteOpenings, ids);
}

export function loadPlayerProfile(): PlayerProfile {
  const def = createDefaultPlayerProfile();
  const saved = safeGet<Partial<PlayerProfile>>(KEYS.profile, {});
  return {
    username: typeof saved.username === 'string' && saved.username.trim() ? saved.username : def.username,
    createdAt: typeof saved.createdAt === 'number' ? saved.createdAt : def.createdAt,
    ratedGameKeys: Array.isArray(saved.ratedGameKeys) ? saved.ratedGameKeys : [],
    ratings: {
      bullet: { ...createEmptyRatingBucket(), ...(saved.ratings?.bullet ?? {}) },
      blitz: { ...createEmptyRatingBucket(), ...(saved.ratings?.blitz ?? {}) },
      rapid: { ...createEmptyRatingBucket(), ...(saved.ratings?.rapid ?? {}) },
      classical: { ...createEmptyRatingBucket(), ...(saved.ratings?.classical ?? {}) },
    },
  };
}

export function savePlayerProfile(profile: PlayerProfile): void {
  safeSet(KEYS.profile, profile);
}
