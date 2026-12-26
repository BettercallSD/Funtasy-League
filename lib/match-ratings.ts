// Pure rules for match ratings, kept free of DB access so they're unit-tested
// directly (lib/match-ratings.test.ts) and shared by the server action, the
// match page, and anything that later swaps in real lineup data.

/** How long after kickoff a finished match stays open for rating. */
export const RATING_WINDOW_HOURS = 7 * 24;
/** A player's/manager's community average is hidden until this many votes. */
export const MIN_VOTES_TO_SHOW = 3;
export const MAX_STARTERS_PER_TEAM = 11;
export const MAX_SUBS_PER_TEAM = 9;

export function ratingClosesAt(kickoffAt: Date): Date {
  return new Date(kickoffAt.getTime() + RATING_WINDOW_HOURS * 60 * 60 * 1000);
}

export type RatingWindow = "not-finished" | "open" | "closed";

export function getRatingWindow(
  match: { status: string; kickoffAt: Date },
  now: Date = new Date(),
): RatingWindow {
  if (match.status !== "FINISHED") return "not-finished";
  return now < ratingClosesAt(match.kickoffAt) ? "open" : "closed";
}

export interface RatingRow {
  playerId: string | null;
  coachId: string | null;
  role: "STARTER" | "SUBSTITUTE" | "MANAGER";
  score: number;
}

export interface RatingSummary {
  /** `p:<playerId>` or `c:<coachId>` */
  key: string;
  votes: number;
  average: number;
  /** Most common role tag across raters (ties go to STARTER). */
  role: "STARTER" | "SUBSTITUTE" | "MANAGER";
}

export function summaryKey(row: { playerId: string | null; coachId: string | null }): string {
  return row.playerId ? `p:${row.playerId}` : `c:${row.coachId}`;
}

export function summarizeRatings(rows: RatingRow[]): Map<string, RatingSummary> {
  const buckets = new Map<string, { sum: number; votes: number; roles: Record<string, number> }>();
  for (const row of rows) {
    const key = summaryKey(row);
    const bucket = buckets.get(key) ?? { sum: 0, votes: 0, roles: {} };
    bucket.sum += row.score;
    bucket.votes += 1;
    bucket.roles[row.role] = (bucket.roles[row.role] ?? 0) + 1;
    buckets.set(key, bucket);
  }

  const result = new Map<string, RatingSummary>();
  for (const [key, bucket] of buckets) {
    const starters = bucket.roles.STARTER ?? 0;
    const subs = bucket.roles.SUBSTITUTE ?? 0;
    const role = key.startsWith("c:") ? "MANAGER" : subs > starters ? "SUBSTITUTE" : "STARTER";
    result.set(key, {
      key,
      votes: bucket.votes,
      average: Math.round((bucket.sum / bucket.votes) * 10) / 10,
      role,
    });
  }
  return result;
}

export interface SubmittedRating {
  playerId?: string;
  coachId?: string;
  role: "STARTER" | "SUBSTITUTE" | "MANAGER";
  score: number;
}

/** Returns an error message, or null if the submission is acceptable.
 * `teamOfPlayer` maps playerId -> teamId for players eligible in this match;
 * `coachTeam` maps coachId -> teamId. */
export function validateSubmission(
  ratings: SubmittedRating[],
  teamOfPlayer: Map<string, string>,
  coachTeam: Map<string, string>,
): string | null {
  const seen = new Set<string>();
  const starters = new Map<string, number>();
  const subs = new Map<string, number>();

  for (const rating of ratings) {
    const id = rating.playerId ?? rating.coachId;
    if (!id) return "Every rating needs a player or a manager.";
    if (rating.playerId && rating.coachId)
      return "A rating can't be for both a player and a manager.";
    if (seen.has(id)) return "You rated the same person twice.";
    seen.add(id);

    if (rating.playerId) {
      const teamId = teamOfPlayer.get(rating.playerId);
      if (!teamId) return "One of the players isn't in this match's squads.";
      if (rating.role === "MANAGER") return "A player can't be rated as a manager.";
      const counter = rating.role === "STARTER" ? starters : subs;
      counter.set(teamId, (counter.get(teamId) ?? 0) + 1);
    } else {
      if (!coachTeam.has(rating.coachId as string)) return "That manager isn't in this match.";
      if (rating.role !== "MANAGER") return "A manager must be rated as a manager.";
    }
  }

  for (const count of starters.values()) {
    if (count > MAX_STARTERS_PER_TEAM) return "A team can have at most 11 starters.";
  }
  for (const count of subs.values()) {
    if (count > MAX_SUBS_PER_TEAM) return "That's too many substitutes for one team.";
  }
  return null;
}
