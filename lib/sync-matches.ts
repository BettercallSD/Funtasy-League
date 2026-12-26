import { prisma } from "@/lib/prisma";
import { fetchMatches, COMPETITION_CODES } from "@/lib/football-data-api";
import { matchTeamByName } from "@/lib/match-team-name";
import type { LeagueSlug } from "@/lib/leagues";
import type { SyncResult } from "@/lib/sync-standings";

function isSupportedLeagueSlug(slug: string): slug is LeagueSlug {
  return slug in COMPETITION_CODES;
}

// Pulls the full fixture list + results for every non-finalized season (one
// football-data.org call per league) and upserts Match rows. Fixtures whose
// teams can't be matched to the season's roster are skipped, not fatal.
export async function syncMatchesForActiveSeasons(): Promise<SyncResult[]> {
  const results: SyncResult[] = [];

  const seasons = await prisma.season.findMany({
    where: { status: { not: "FINALIZED" } },
    include: { league: true, seasonTeams: { include: { team: true } } },
  });

  for (const season of seasons) {
    const leagueSlug = season.league.slug;
    if (!isSupportedLeagueSlug(leagueSlug)) {
      results.push({ leagueSlug, status: "skipped", message: "no competition code mapping" });
      continue;
    }

    try {
      const external = await fetchMatches(leagueSlug);
      const candidateTeams = season.seasonTeams.map((seasonTeam) => ({
        id: seasonTeam.teamId,
        name: seasonTeam.team.name,
      }));

      const existing = await prisma.match.findMany({
        where: { seasonId: season.id },
        select: {
          externalId: true,
          status: true,
          homeScore: true,
          awayScore: true,
          kickoffAt: true,
        },
      });
      const existingById = new Map(existing.map((match) => [match.externalId, match]));

      const toCreate = [];
      let updated = 0;
      let unmatched = 0;

      for (const match of external) {
        const homeTeamId = matchTeamByName(match.homeTeamExternalName, candidateTeams);
        const awayTeamId = matchTeamByName(match.awayTeamExternalName, candidateTeams);
        if (!homeTeamId || !awayTeamId || homeTeamId === awayTeamId) {
          unmatched += 1;
          continue;
        }

        const current = existingById.get(match.externalId);
        if (!current) {
          toCreate.push({
            seasonId: season.id,
            externalId: match.externalId,
            matchday: match.matchday,
            kickoffAt: match.kickoffAt,
            status: match.status,
            homeTeamId,
            awayTeamId,
            homeScore: match.homeScore,
            awayScore: match.awayScore,
          });
          continue;
        }

        const changed =
          current.status !== match.status ||
          current.homeScore !== match.homeScore ||
          current.awayScore !== match.awayScore ||
          current.kickoffAt.getTime() !== match.kickoffAt.getTime();
        if (changed) {
          await prisma.match.update({
            where: { externalId: match.externalId },
            data: {
              status: match.status,
              homeScore: match.homeScore,
              awayScore: match.awayScore,
              kickoffAt: match.kickoffAt,
              matchday: match.matchday,
            },
          });
          updated += 1;
        }
      }

      if (toCreate.length > 0) {
        await prisma.match.createMany({ data: toCreate, skipDuplicates: true });
      }

      results.push({
        leagueSlug,
        status: "ok",
        message: `${toCreate.length} new, ${updated} updated, ${unmatched} unmatched`,
      });
    } catch (error) {
      results.push({
        leagueSlug,
        status: "error",
        message: error instanceof Error ? error.message : String(error),
      });
    }
  }

  return results;
}
