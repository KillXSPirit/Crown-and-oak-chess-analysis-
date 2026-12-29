import type {
  PlayerProfile,
  PlayerRatings,
  RatingBucket,
  RatingCategory,
  RatingPoint,
  TimeControlId,
} from '../types/chess';

const DEFAULT_START_RATING = 1200;

export function createEmptyRatingBucket(startRating = DEFAULT_START_RATING): RatingBucket {
  return {
    current: startRating,
    peak: startRating,
    games: 0,
    wins: 0,
    losses: 0,
    draws: 0,
    history: [],
  };
}

export function createDefaultPlayerProfile(username = 'Crown & Oak Player'): PlayerProfile {
  const ratings: PlayerRatings = {
    bullet: createEmptyRatingBucket(),
    blitz: createEmptyRatingBucket(),
    rapid: createEmptyRatingBucket(),
    classical: createEmptyRatingBucket(),
  };
  return {
    username,
    createdAt: Date.now(),
    ratings,
    ratedGameKeys: [],
  };
}

export function mapTimeControlToRatingCategory(tc: TimeControlId): Exclude<RatingCategory, 'puzzles'> {
  switch (tc) {
    case 'bullet_1_0':
      return 'bullet';
    case 'blitz_3_2':
    case 'blitz_5_0':
      return 'blitz';
    case 'classical_30_0':
      return 'classical';
    case 'rapid_10_0':
    case 'untimed':
    default:
      return 'rapid';
  }
}

/** Standard Elo rating update with provisional K-factor scaling */
export function calculateEloUpdate(
  playerRating: number,
  opponentRating: number,
  score: 0 | 0.5 | 1,
  gamesPlayed: number
): { nextRating: number; delta: number } {
  const expected = 1 / (1 + Math.pow(10, (opponentRating - playerRating) / 400));
  const k = gamesPlayed < 20 ? 32 : gamesPlayed < 60 ? 24 : 16;
  const delta = Math.round(k * (score - expected));
  const nextRating = Math.max(400, Math.min(3500, playerRating + delta));
  return { nextRating, delta: nextRating - playerRating };
}

export function applyCompletedGameToProfile(params: {
  profile: PlayerProfile;
  gameKey: string;
  gameId: string;
  category: Exclude<RatingCategory, 'puzzles'>;
  opponentElo: number;
  score: 0 | 0.5 | 1;
  timestamp?: number;
}): { profile: PlayerProfile; delta: number; applied: boolean } {
  const { profile, gameKey, gameId, category, opponentElo, score, timestamp = Date.now() } = params;

  // Strictly prevent updating ratings twice for the same game
  if (profile.ratedGameKeys.includes(gameKey)) {
    return { profile, delta: 0, applied: false };
  }

  const bucket = profile.ratings[category] ?? createEmptyRatingBucket();
  const { nextRating, delta } = calculateEloUpdate(bucket.current, opponentElo, score, bucket.games);
  const point: RatingPoint = {
    rating: nextRating,
    delta,
    timestamp,
    gameId,
    opponentElo,
  };

  const nextBucket: RatingBucket = {
    current: nextRating,
    peak: Math.max(bucket.peak, nextRating),
    games: bucket.games + 1,
    wins: bucket.wins + (score === 1 ? 1 : 0),
    losses: bucket.losses + (score === 0 ? 1 : 0),
    draws: bucket.draws + (score === 0.5 ? 1 : 0),
    history: [...bucket.history, point].slice(-200),
  };

  return {
    profile: {
      ...profile,
      ratings: {
        ...profile.ratings,
        [category]: nextBucket,
      },
      ratedGameKeys: [...profile.ratedGameKeys, gameKey].slice(-500),
    },
    delta,
    applied: true,
  };
}

export function computePeriodRatingDelta(history: RatingPoint[], days: number): number | null {
  if (!history.length) return null;
  const cutoff = Date.now() - days * 86_400_000;
  const periodPoints = history.filter((p) => p.timestamp >= cutoff);
  if (!periodPoints.length) return 0;
  return periodPoints.reduce((sum, p) => sum + p.delta, 0);
}

export function formatDuration(seconds?: number): string {
  if (!seconds || seconds <= 0) return '—';
  if (seconds < 60) return `${Math.round(seconds)}s`;
  const m = Math.floor(seconds / 60);
  const s = Math.round(seconds % 60);
  if (m >= 60) {
    const h = Math.floor(m / 60);
    return `${h}h ${m % 60}m`;
  }
  return `${m}m ${String(s).padStart(2, '0')}s`;
}
