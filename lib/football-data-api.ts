import type { LeagueSlug } from "@/lib/leagues";

// football-data.org free tier: 10 requests/minute, no assists data at all.
// This module is a thin fetch wrapper only — matching external team/player
// names to our own Team/Player rows happens in the sync job that calls it
// (lib/sync-standings.ts), since that needs DB access this module shouldn't.

const FOOTBALL_DATA_BASE_URL = "https://api.football-data.org/v4";

export const COMPETITION_CODES: Record<LeagueSlug, string> = {
  "premier-league": "PL",
  "la-liga": "PD",
  "serie-a": "SA",
  bundesliga: "BL1",
  "ligue-1": "FL1",
};

export interface StandingsRow {
  teamExternalName: string;
  position: number;
}

export interface TopScorerResult {
  playerName: string;
  teamExternalName: string | null;
}

export interface SquadPlayer {
  name: string;
  position: string | null;
  dateOfBirth: string | null;
}

export interface TeamSquad {
  teamExternalName: string;
  coachName: string | null;
  players: SquadPlayer[];
}

export type ExternalMatchStatus = "SCHEDULED" | "LIVE" | "FINISHED" | "OTHER";

export interface ExternalMatch {
  externalId: number;
  kickoffAt: Date;
  matchday: number | null;
  status: ExternalMatchStatus;
  homeTeamExternalName: string;
  awayTeamExternalName: string;
  homeScore: number | null;
  awayScore: number | null;
}

async function footballDataFetch(path: string): Promise<unknown> {
  const apiKey = process.env.FOOTBALL_DATA_API_KEY;
  if (!apiKey) {
    throw new Error("FOOTBALL_DATA_API_KEY is not set");
  }
  const response = await fetch(`${FOOTBALL_DATA_BASE_URL}${path}`, {
    headers: { "X-Auth-Token": apiKey },
  });
  if (response.status === 429) {
    throw new Error("football-data.org rate limit hit");
  }
  if (!response.ok) {
    throw new Error(`football-data.org request failed: ${response.status} ${response.statusText}`);
  }
  return response.json();
}

export async function fetchStandings(leagueSlug: LeagueSlug): Promise<StandingsRow[]> {
  const code = COMPETITION_CODES[leagueSlug];
  const data = (await footballDataFetch(`/competitions/${code}/standings`)) as {
    standings: { type: string; table: { position: number; team: { name: string } }[] }[];
  };
  const total = data.standings.find((table) => table.type === "TOTAL");
  if (!total) return [];
  return total.table.map((row) => ({ teamExternalName: row.team.name, position: row.position }));
}

export async function fetchTopScorer(leagueSlug: LeagueSlug): Promise<TopScorerResult | null> {
  const code = COMPETITION_CODES[leagueSlug];
  const data = (await footballDataFetch(`/competitions/${code}/scorers?limit=1`)) as {
    scorers: { player: { name: string }; team?: { name: string } }[];
  };
  const top = data.scorers[0];
  if (!top) return null;
  return { playerName: top.player.name, teamExternalName: top.team?.name ?? null };
}

// One call returns every team's full squad for the competition — much
// cheaper on the free-tier rate limit than one request per team.
export async function fetchSquads(leagueSlug: LeagueSlug): Promise<TeamSquad[]> {
  const code = COMPETITION_CODES[leagueSlug];
  const data = (await footballDataFetch(`/competitions/${code}/teams`)) as {
    teams: {
      name: string;
      coach?: { name?: string | null } | null;
      squad: { name: string; position?: string | null; dateOfBirth?: string | null }[];
    }[];
  };
  return data.teams.map((team) => ({
    teamExternalName: team.name,
    coachName: team.coach?.name?.trim() || null,
    players: (team.squad ?? []).map((player) => ({
      name: player.name,
      position: player.position ?? null,
      dateOfBirth: player.dateOfBirth ?? null,
    })),
  }));
}

export interface TeamCrest {
  teamExternalName: string;
  crestUrl: string | null;
}

export async function fetchTeamCrests(leagueSlug: LeagueSlug): Promise<TeamCrest[]> {
  const code = COMPETITION_CODES[leagueSlug];
  const data = (await footballDataFetch(`/competitions/${code}/teams`)) as {
    teams: { name: string; crest: string | null }[];
  };
  return data.teams.map((team) => ({ teamExternalName: team.name, crestUrl: team.crest ?? null }));
}

function toMatchStatus(raw: string): ExternalMatchStatus {
  if (raw === "FINISHED") return "FINISHED";
  if (raw === "IN_PLAY" || raw === "PAUSED") return "LIVE";
  if (raw === "SCHEDULED" || raw === "TIMED") return "SCHEDULED";
  return "OTHER";
}

// One call returns the whole season's fixtures and results.
export async function fetchMatches(leagueSlug: LeagueSlug): Promise<ExternalMatch[]> {
  const code = COMPETITION_CODES[leagueSlug];
  const data = (await footballDataFetch(`/competitions/${code}/matches`)) as {
    matches: {
      id: number;
      utcDate: string;
      status: string;
      matchday?: number | null;
      homeTeam: { name?: string | null };
      awayTeam: { name?: string | null };
      score?: { fullTime?: { home?: number | null; away?: number | null } };
    }[];
  };
  return data.matches
    .filter((match) => match.homeTeam.name && match.awayTeam.name)
    .map((match) => ({
      externalId: match.id,
      kickoffAt: new Date(match.utcDate),
      matchday: match.matchday ?? null,
      status: toMatchStatus(match.status),
      homeTeamExternalName: match.homeTeam.name as string,
      awayTeamExternalName: match.awayTeam.name as string,
      homeScore: match.score?.fullTime?.home ?? null,
      awayScore: match.score?.fullTime?.away ?? null,
    }));
}

export function delay(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}
