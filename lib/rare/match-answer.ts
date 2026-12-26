import { normalizeName } from "../normalize-name";
import { normalizeTeamName } from "../match-team-name";

// Resolves what a player typed ("haland", "bruno fernandes") to one of the
// valid answers for a prompt. Pure — the API route supplies the candidates.
//
//   exact      the text names exactly one valid answer → shoot straight away
//   fuzzy      a likely typo of exactly one answer → ask them to press Enter again
//   ambiguous  several answers fit (e.g. "silva") → they have to say which
//   none       nothing close enough

export interface AnswerCandidate {
  id: string;
  /** Output of `normalizeForMatch` / `normalizeTeamForMatch`. */
  normalized: string;
}

export type Resolution =
  | { status: "exact"; id: string }
  | { status: "fuzzy"; id: string }
  | { status: "ambiguous"; ids: string[] }
  | { status: "none" };

export function normalizeForMatch(input: string): string {
  return normalizeName(input)
    .replace(/[^a-z0-9\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

// Clubs: also drop filler words ("FC", "CF"...) so "Arsenal" matches "Arsenal FC".
export function normalizeTeamForMatch(input: string): string {
  return normalizeTeamName(normalizeName(input));
}

export function levenshtein(a: string, b: string): number {
  if (a === b) return 0;
  if (a.length === 0) return b.length;
  if (b.length === 0) return a.length;
  let previous = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i += 1) {
    const current = [i];
    for (let j = 1; j <= b.length; j += 1) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      current[j] = Math.min(previous[j] + 1, current[j - 1] + 1, previous[j - 1] + cost);
    }
    previous = current;
  }
  return previous[b.length];
}

const MAX_FUZZY_DISTANCE = 0.34;
const NEAR_TIE = 0.04;
const MAX_OPTIONS = 5;

// Short words are too noisy to correct ("pau" -> "paul"), so below 4
// characters a token only counts if it matches exactly.
function tokenDistance(queryToken: string, candidateToken: string): number {
  if (queryToken === candidateToken) return 0;
  if (queryToken.length < 4 || candidateToken.length < 4) return 1;
  return (
    levenshtein(queryToken, candidateToken) / Math.max(queryToken.length, candidateToken.length)
  );
}

function fuzzyScore(queryTokens: string[], query: string, candidate: AnswerCandidate): number {
  const candidateTokens = candidate.normalized.split(" ");
  const perToken =
    queryTokens
      .map((token) => Math.min(...candidateTokens.map((other) => tokenDistance(token, other))))
      .reduce((sum, value) => sum + value, 0) / queryTokens.length;
  const whole =
    query.length >= 4 && candidate.normalized.length >= 4
      ? levenshtein(query, candidate.normalized) /
        Math.max(query.length, candidate.normalized.length)
      : 1;
  return Math.min(perToken, whole);
}

// A candidate may appear once per alias, so ids can repeat.
function uniqueIds(entries: { id: string }[]): string[] {
  return [...new Set(entries.map((entry) => entry.id))];
}

export function resolveAnswer(normalizedQuery: string, candidates: AnswerCandidate[]): Resolution {
  const query = normalizedQuery.trim();
  if (query === "") return { status: "none" };
  const queryTokens = query.split(" ");

  const sameName = uniqueIds(candidates.filter((candidate) => candidate.normalized === query));
  if (sameName.length === 1) return { status: "exact", id: sameName[0] };
  if (sameName.length > 1) return { status: "ambiguous", ids: sameName.slice(0, MAX_OPTIONS) };

  // Every typed word is a whole word of the answer ("haaland" -> "Erling Haaland").
  const wordHits = uniqueIds(
    candidates.filter((candidate) => {
      const tokens = candidate.normalized.split(" ");
      return queryTokens.every((token) => tokens.includes(token));
    }),
  );
  if (wordHits.length === 1) return { status: "exact", id: wordHits[0] };
  if (wordHits.length > 1) return { status: "ambiguous", ids: wordHits.slice(0, MAX_OPTIONS) };

  const scored = candidates
    .map((candidate) => ({ id: candidate.id, score: fuzzyScore(queryTokens, query, candidate) }))
    .filter((entry) => entry.score <= MAX_FUZZY_DISTANCE)
    .sort((a, b) => a.score - b.score);
  if (scored.length === 0) return { status: "none" };

  const close = uniqueIds(scored.filter((entry) => entry.score - scored[0].score <= NEAR_TIE));
  if (close.length > 1) return { status: "ambiguous", ids: close.slice(0, MAX_OPTIONS) };
  return { status: "fuzzy", id: scored[0].id };
}
