import { normalizeName } from "../normalize-name";
import type { PlayerFilter } from "./filters";
import { getTrivia } from "./trivia";

// Hand-set scores by how obvious an answer is. With few players, "how many
// others picked it" says nothing, so these apply the moment you shoot.
// Squad questions with no rule here are still scored by the crowd.

/** What any answer not named in a squad rule is worth. */
export const UNLISTED_POINTS = 70;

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

export function fixedPoints(
  prompt: { kind: "PLAYER" | "TEAM" | "TRIVIA"; filter: unknown },
  answer: { id: string; name: string },
): number | null {
  if (prompt.kind === "TRIVIA") {
    return getTrivia(prompt.filter)?.answers.find((a) => a.id === answer.id)?.points ?? null;
  }
  if (prompt.kind !== "PLAYER") return null;
  const rule = SQUAD_RULES.find((r) => r.applies(prompt.filter as PlayerFilter));
  if (!rule) return null;
  return rule.points[normalizeName(answer.name)] ?? UNLISTED_POINTS;
}
