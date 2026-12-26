import { getLeague, LEAGUES, type LeagueSlug } from "../leagues";
import type { PlayerFilter, TeamFilter } from "./filters";
import { TRIVIA } from "./trivia";

export const PROMPTS_PER_DAY = 7;
/** A prompt needs at least this many valid answers, or it's too narrow to be fun. */
export const MIN_VALID_ANSWERS = 8;
const MIN_VALID_TEAM_ANSWERS = 3;
const MIN_VALID_CLUB_ANSWERS = 5;

/** Football season a date falls in, e.g. "2026/27". */
export function seasonLabel(date: string): string {
  const year = Number(date.slice(0, 4));
  const start = Number(date.slice(5, 7)) >= 7 ? year : year - 1;
  return `${start}/${String(start + 1).slice(2)}`;
}
const MATCH_TRIVIA_PER_DAY = 2;
const BALLON_TRIVIA_PER_DAY = 1;

export type GeneratedPrompt =
  | { text: string; kind: "PLAYER"; filter: PlayerFilter }
  | { text: string; kind: "TEAM"; filter: TeamFilter }
  | { text: string; kind: "TRIVIA"; filter: { triviaId: string } };

export type AnswerCounter = (prompt: GeneratedPrompt) => Promise<number>;

// Small seeded PRNG so the same date always yields the same candidate order.
function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function seedFromDate(date: string): number {
  let hash = 2166136261;
  for (const char of date) {
    hash ^= char.charCodeAt(0);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

const LETTERS = "abcdfgjlmnprst".split("");
const POSITIONS = [
  { value: "Goalkeeper", label: "goalkeeper" },
  { value: "Defence", label: "defender" },
  { value: "Midfield", label: "midfielder" },
  { value: "Offence", label: "forward" },
] as const;

function pick<T>(rng: () => number, items: readonly T[]): T {
  return items[Math.floor(rng() * items.length)];
}

function leagueName(slug: LeagueSlug): string {
  return getLeague(slug)?.name ?? slug;
}

// "in the Premier League" / "in La Liga" — only some leagues take "the".
const THE_LEAGUES = new Set<LeagueSlug>(["premier-league", "bundesliga"]);
function inLeague(slug: LeagueSlug): string {
  return `${THE_LEAGUES.has(slug) ? "the " : ""}${leagueName(slug)}`;
}

type Template = (rng: () => number) => GeneratedPrompt;

// "Name a forward in Ligue 1" had hundreds of answers — outfield questions are
// asked club by club instead.
const CLUBS = [
  "Arsenal",
  "Chelsea",
  "Liverpool",
  "Manchester City",
  "Manchester United",
  "Tottenham Hotspur",
  "Barcelona",
  "Real Madrid",
  "Atlético Madrid",
  "Juventus",
  "Inter Milan",
  "AC Milan",
  "Napoli",
  "Bayern Munich",
  "Borussia Dortmund",
  "Paris Saint-Germain",
  "Marseille",
  "Lyon",
];
const OUTFIELD = POSITIONS.filter((position) => position.value !== "Goalkeeper");

const TEMPLATES: Template[] = [
  (rng) => {
    const club = pick(rng, CLUBS);
    const position = pick(rng, OUTFIELD);
    return {
      kind: "PLAYER",
      text: `Name a ${club} ${position.label}`,
      filter: { teamName: club, position: position.value },
    };
  },
  (rng) => {
    const league = pick(rng, LEAGUES).slug;
    return {
      kind: "PLAYER",
      text: `Name a goalkeeper in ${inLeague(league)}`,
      filter: { leagueSlug: league, position: "Goalkeeper" },
    };
  },
  (rng) => {
    const league = pick(rng, LEAGUES).slug;
    const year = 1992 + Math.floor(rng() * 15); // 1992-2006
    return {
      kind: "PLAYER",
      text: `Name a ${leagueName(league)} player born in ${year}`,
      filter: { leagueSlug: league, bornYear: year },
    };
  },
  (rng) => {
    const league = pick(rng, LEAGUES).slug;
    const age = 32 + Math.floor(rng() * 4); // 32-35
    return {
      kind: "PLAYER",
      text: `Name a ${leagueName(league)} player aged ${age} or older`,
      filter: { leagueSlug: league, minAge: age },
    };
  },
  (rng) => {
    const league = pick(rng, LEAGUES).slug;
    const position = pick(rng, POSITIONS);
    const age = 19 + Math.floor(rng() * 3); // 19-21
    return {
      kind: "PLAYER",
      text: `Name a ${leagueName(league)} ${position.label} aged ${age} or younger`,
      filter: { leagueSlug: league, position: position.value, maxAge: age },
    };
  },
  (rng) => {
    const league = pick(rng, LEAGUES).slug;
    const letter = pick(rng, LETTERS);
    return {
      kind: "PLAYER",
      text: `Name a ${leagueName(league)} player whose first name or surname starts with ${letter.toUpperCase()}`,
      filter: { leagueSlug: league, startsWith: letter },
    };
  },
  (rng) => {
    const league = pick(rng, LEAGUES).slug;
    const letter = pick(rng, LETTERS);
    return {
      kind: "TEAM",
      text: `Name a ${leagueName(league)} club starting with ${letter.toUpperCase()}`,
      filter: { leagueSlug: league, startsWith: letter },
    };
  },
];

function promptKey(prompt: GeneratedPrompt): string {
  return `${prompt.kind}:${JSON.stringify(prompt.filter)}`;
}

function pickTrivia(
  rng: () => number,
  category: "match" | "ballon",
  count: number,
): GeneratedPrompt[] {
  const pool = TRIVIA.filter((question) => question.category === category);
  const picked: GeneratedPrompt[] = [];
  while (picked.length < count && pool.length > 0) {
    const [question] = pool.splice(Math.floor(rng() * pool.length), 1);
    picked.push({ kind: "TRIVIA", text: question.text, filter: { triviaId: question.id } });
  }
  return picked;
}

/** Builds the day's prompts. `countAnswers` checks each candidate against the
 * real database so a prompt is only used if enough valid answers exist. */
export async function generateDailyPrompts(
  date: string,
  countAnswers: AnswerCounter,
): Promise<GeneratedPrompt[]> {
  const rng = mulberry32(seedFromDate(date));
  const chosen: GeneratedPrompt[] = [];
  const seen = new Set<string>();
  const trivia = [
    ...pickTrivia(rng, "match", MATCH_TRIVIA_PER_DAY),
    ...pickTrivia(rng, "ballon", BALLON_TRIVIA_PER_DAY),
  ];
  const fromData = PROMPTS_PER_DAY - trivia.length;

  for (let attempt = 0; attempt < 200 && chosen.length < fromData; attempt += 1) {
    // Rotate through templates so a day mixes formats instead of seven of one.
    const template = TEMPLATES[(chosen.length + attempt) % TEMPLATES.length];
    const candidate = template(rng);
    const key = promptKey(candidate);
    if (seen.has(key)) continue;
    seen.add(key);

    const needed =
      candidate.kind === "TEAM"
        ? MIN_VALID_TEAM_ANSWERS
        : candidate.kind === "PLAYER" && candidate.filter.teamName
          ? MIN_VALID_CLUB_ANSWERS
          : MIN_VALID_ANSWERS;
    if ((await countAnswers(candidate)) >= needed) {
      // Squad answers change every window, so say which season we mean.
      chosen.push({ ...candidate, text: `${candidate.text} (${seasonLabel(date)} squad)` });
    }
  }
  // Alternate squad questions with history questions.
  const mixed: GeneratedPrompt[] = [];
  for (let i = 0; i < Math.max(chosen.length, trivia.length); i += 1) {
    if (chosen[i]) mixed.push(chosen[i]);
    if (trivia[i]) mixed.push(trivia[i]);
  }
  return mixed;
}
