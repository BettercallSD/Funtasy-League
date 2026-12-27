import { normalizeName } from "../normalize-name";
import type { PlayerFilter } from "./filters";
import { getTrivia } from "./trivia";
import fame from "./fame.json";

// Scores set in advance by how niche an answer is, so they apply the moment
// you shoot. History answers are hand-set in trivia.ts; squad answers are
// ranked by Wikipedia pageviews (fame.json) among that question's answers.

interface SquadRule {
  applies: (filter: PlayerFilter) => boolean;
  /** Keyed by the player's name, lower case without accents. */
  points: Record<string, number>;
}

const SQUAD_RULES: SquadRule[] = [
  {
    applies: (f) => f.leagueSlug === "ligue-1" && f.position === "Goalkeeper",
    points: { "matvei safonov": 20 },
  },
  {
    applies: (f) => f.leagueSlug === "ligue-1" && f.minAge !== undefined && !f.position,
    points: { "olivier giroud": 20 },
  },
];

const VIEWS: Record<string, number> = fame;

/** Points by the share of the other valid answers that are better known. */
function pointsForRank(betterKnown: number): number {
  if (betterKnown < 0.1) return 20;
  if (betterKnown < 0.3) return 30;
  if (betterKnown < 0.6) return 60;
  if (betterKnown < 0.85) return 85;
  return 100;
}

/** Used when there's nothing to rank against — every answer still scores. */
const TEAM_POINTS = 30;
const UNRANKED_POINTS = 60;

/** `pool` is the names of every valid answer to a squad question. */
export function fixedPoints(
  prompt: { kind: "PLAYER" | "TEAM" | "TRIVIA"; filter: unknown },
  answer: { id: string; name: string },
  pool: string[] = [],
  views: Record<string, number> = VIEWS,
): number {
  if (prompt.kind === "TRIVIA") {
    const listed = getTrivia(prompt.filter)?.answers.find((a) => a.id === answer.id);
    return listed?.points ?? UNRANKED_POINTS;
  }
  if (prompt.kind === "TEAM") return TEAM_POINTS;
  const name = normalizeName(answer.name);
  const rule = SQUAD_RULES.find((r) => r.applies(prompt.filter as PlayerFilter));
  if (rule?.points[name] !== undefined) return rule.points[name];
  const mine = views[name];
  const known = pool.map((other) => views[normalizeName(other)]).filter((n) => n !== undefined);
  if (mine === undefined || known.length < 2) return UNRANKED_POINTS;
  const above = known.filter((n) => n > mine).length;
  return pointsForRank(above / (known.length - 1));
}
