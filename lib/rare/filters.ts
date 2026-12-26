import { z } from "zod";
import type { Prisma } from "@/lib/generated/prisma/client";

// A prompt's machine-readable rule. The same filter decides which answers
// the search endpoint offers and which picks the server accepts, so a
// player can never be scored on an answer that doesn't fit the prompt.

const leagueSlugSchema = z.enum(["premier-league", "la-liga", "serie-a", "bundesliga", "ligue-1"]);
const letterSchema = z.string().regex(/^[a-z]$/);

export const playerFilterSchema = z.object({
  teamName: z.string().optional(),
  leagueSlug: leagueSlugSchema.optional(),
  position: z.enum(["Goalkeeper", "Defence", "Midfield", "Offence"]).optional(),
  bornYear: z.number().int().min(1960).max(2015).optional(),
  minAge: z.number().int().min(15).max(45).optional(),
  maxAge: z.number().int().min(15).max(45).optional(),
  startsWith: letterSchema.optional(),
});
export type PlayerFilter = z.infer<typeof playerFilterSchema>;

export const teamFilterSchema = z.object({
  leagueSlug: leagueSlugSchema.optional(),
  startsWith: letterSchema.optional(),
});
export type TeamFilter = z.infer<typeof teamFilterSchema>;

// Only clubs/players in a season that is still running count — keeps a
// finalized season's old squads out of today's prompts.
function activeSeasonWhere(leagueSlug: string | undefined): Prisma.SeasonWhereInput {
  return {
    status: { not: "FINALIZED" },
    ...(leagueSlug ? { league: { slug: leagueSlug } } : {}),
  };
}

function yearsAgo(now: Date, years: number): Date {
  return new Date(Date.UTC(now.getUTCFullYear() - years, now.getUTCMonth(), now.getUTCDate()));
}

function baseWhere(filter: PlayerFilter, now: Date = new Date()): Prisma.PlayerWhereInput {
  const dateOfBirth: Prisma.DateTimeFilter = {};
  if (filter.bornYear !== undefined) {
    dateOfBirth.gte = new Date(Date.UTC(filter.bornYear, 0, 1));
    dateOfBirth.lte = new Date(Date.UTC(filter.bornYear, 11, 31, 23, 59, 59));
  }
  // age >= minAge  <=>  born on or before (today - minAge years)
  if (filter.minAge !== undefined) dateOfBirth.lte = yearsAgo(now, filter.minAge);
  // age <= maxAge  <=>  born after (today - (maxAge + 1) years)
  if (filter.maxAge !== undefined) dateOfBirth.gt = yearsAgo(now, filter.maxAge + 1);

  return {
    currentTeam: { seasonTeams: { some: { season: activeSeasonWhere(filter.leagueSlug) } } },
    ...(filter.position ? { position: filter.position } : {}),
    ...(Object.keys(dateOfBirth).length > 0 ? { dateOfBirth } : {}),
    // People know players by surname, so any part of the name counts.
    ...(filter.startsWith
      ? {
          OR: [
            { normalizedName: { startsWith: filter.startsWith } },
            { normalizedName: { contains: ` ${filter.startsWith}` } },
          ],
        }
      : {}),
  };
}

export function buildPlayerWhere(
  filter: PlayerFilter,
  now: Date = new Date(),
): Prisma.PlayerWhereInput {
  const where = baseWhere(filter, now);
  if (!filter.teamName) return where;
  return { AND: [where, { currentTeam: { is: { name: filter.teamName } } }] };
}

export function buildTeamWhere(filter: TeamFilter): Prisma.TeamWhereInput {
  return {
    seasonTeams: { some: { season: activeSeasonWhere(filter.leagueSlug) } },
    ...(filter.startsWith ? { name: { startsWith: filter.startsWith, mode: "insensitive" } } : {}),
  };
}
