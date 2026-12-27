// Rarity scoring: the fewer players gave the same answer, the more it pays.
// Pure — takes one entry per pick, returns a tier + points per pick.

export type RarityTierName = "LEGENDARY" | "DEEP_CUT" | "RARE" | "COMMON" | "CROWD";

/** Seconds a player gets per question. Wrong guesses are free until it runs out. */
/** The "1 in N players" estimate shown with a score — derived from the points, not counted. */
export function oneIn(points: number): number {
  return Math.max(2, Math.round(2 ** (points / 14)));
}

/** The day Worldie went live — its puzzle is #1. */
const FIRST_DAY = "2026-12-26";

/** The daily puzzle's number: #1 on the first day, one more every UTC day. */
export function puzzleNumber(date: string): number {
  return Math.round((Date.parse(date) - Date.parse(FIRST_DAY)) / 86_400_000) + 1;
}

export const QUESTION_SECONDS = 30;

/** Which answer a stored pick holds; null means the clock ran out. */
export function pickKey(pick: {
  playerId: string | null;
  teamId: string | null;
  answerKey: string | null;
}): string | null {
  if (pick.playerId) return `p:${pick.playerId}`;
  if (pick.teamId) return `t:${pick.teamId}`;
  if (pick.answerKey) return `a:${pick.answerKey}`;
  return null;
}

/** Below this many answers a prompt isn't scored — rarity needs a crowd. */
export const MIN_PICKS_TO_SCORE = 10;

export const TIER_POINTS: Record<RarityTierName, number> = {
  LEGENDARY: 100,
  DEEP_CUT: 85,
  RARE: 60,
  COMMON: 30,
  CROWD: 10,
};

export const TIER_LABELS: Record<RarityTierName, string> = {
  LEGENDARY: "Worldie",
  DEEP_CUT: "Screamer",
  RARE: "Curler",
  COMMON: "Poked home",
  CROWD: "Tap-in",
};

/** Pitch-side flavour line for each tier. */
export const TIER_BLURBS: Record<RarityTierName, string> = {
  LEGENDARY: "Nobody else even thought of it.",
  DEEP_CUT: "Top corner. Keeper never moved.",
  RARE: "Bent it round the wall.",
  COMMON: "Scrappy, but it counts.",
  CROWD: "Everyone was scoring that one.",
};

/** Short markers for share text. */
export const TIER_EMOJI: Record<RarityTierName, string> = {
  LEGENDARY: "🔥",
  DEEP_CUT: "🚀",
  RARE: "🌀",
  COMMON: "👟",
  CROWD: "🥱",
};

/** The tier a hand-set score earns, so fixed scores get the same goals. */
export function tierForPoints(points: number): RarityTierName {
  if (points >= 90) return "LEGENDARY";
  if (points >= 70) return "DEEP_CUT";
  if (points >= 50) return "RARE";
  if (points >= 28) return "COMMON";
  return "CROWD";
}

export function tierForShare(count: number, total: number): RarityTierName {
  if (count === 1) return "LEGENDARY";
  const share = count / total;
  if (share <= 0.05) return "DEEP_CUT";
  if (share <= 0.15) return "RARE";
  if (share <= 0.35) return "COMMON";
  return "CROWD";
}

export interface PickInput {
  id: string;
  /** See `pickKey`. */
  answerKey: string;
}

/** Returns null when there aren't enough picks to say anything about rarity. */
export function scorePrompt(
  picks: PickInput[],
): Map<string, { tier: RarityTierName; points: number }> | null {
  if (picks.length < MIN_PICKS_TO_SCORE) return null;

  const counts = new Map<string, number>();
  for (const pick of picks) counts.set(pick.answerKey, (counts.get(pick.answerKey) ?? 0) + 1);

  const result = new Map<string, { tier: RarityTierName; points: number }>();
  for (const pick of picks) {
    const tier = tierForShare(counts.get(pick.answerKey) as number, picks.length);
    result.set(pick.id, { tier, points: TIER_POINTS[tier] });
  }
  return result;
}
