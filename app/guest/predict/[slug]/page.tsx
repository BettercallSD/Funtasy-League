import Link from "next/link";
import { notFound } from "next/navigation";
import { getLeague, LEAGUE_ACCENT_CLASSES } from "@/lib/leagues";
import { prisma } from "@/lib/prisma";
import { getPopularPlayerPicks } from "@/lib/popular-awards";
import { LeagueSubNav } from "@/components/league-subnav";
import { GuestPredictionForm } from "@/components/guest-prediction-form";
import { PointsExplainer } from "@/components/points-explainer";
import type { PredictionTeam } from "@/components/prediction-board";
import type { TeamOption } from "@/components/team-picker";

export default async function GuestPredictPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const leagueConfig = getLeague(slug);
  if (!leagueConfig) notFound();
  const accent = LEAGUE_ACCENT_CLASSES[leagueConfig.slug];

  // Guests can predict "any time" (CLAUDE.md) — no predictionLockAt gating,
  // unlike the authenticated flow. Just needs a season that isn't over yet.
  const season = await prisma.season.findFirst({
    where: { league: { slug }, status: { not: "FINALIZED" } },
    orderBy: { year: "desc" },
    include: {
      seasonTeams: { include: { team: true }, orderBy: { team: { name: "asc" } } },
    },
  });

  if (!season || season.seasonTeams.length === 0) {
    return (
      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-6 sm:py-8">
        <div className={`border-l-4 ${accent.border} pl-4`}>
          <p className={`font-display text-xs font-bold tracking-widest uppercase ${accent.text}`}>
            {leagueConfig.name}
          </p>
          <h1 className="font-display mt-0.5 text-3xl font-bold uppercase">Guest prediction</h1>
        </div>
        <LeagueSubNav slug={leagueConfig.slug} />
        <div className="bk-panel mt-6 p-8 text-center">
          <p className="text-bk-text-secondary text-sm">
            No season is open for predictions yet — check back once the commissioner sets one up.
          </p>
        </div>
      </main>
    );
  }

  const initialTeams: PredictionTeam[] = season.seasonTeams.map((seasonTeam) => ({
    id: seasonTeam.teamId,
    name: seasonTeam.team.name,
    shortName: seasonTeam.team.shortName,
    crestUrl: seasonTeam.team.crestUrl,
  }));

  const awardTeams: TeamOption[] = season.seasonTeams.map((seasonTeam) => ({
    id: seasonTeam.teamId,
    name: seasonTeam.team.name,
    crestUrl: seasonTeam.team.crestUrl,
  }));

  const popular = await getPopularPlayerPicks(season.id);
  const zones = {
    championsLeagueSlots: season.championsLeagueSlots,
    europaLeagueSlots: season.europaLeagueSlots,
    conferenceLeagueSlots: season.conferenceLeagueSlots,
    playoffRelegationCount: season.playoffRelegationCount,
    directRelegationCount: season.directRelegationCount,
  };

  return (
    <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-6 sm:py-8">
      <div className={`border-l-4 ${accent.border} pl-4`}>
        <p className={`font-display text-xs font-bold tracking-widest uppercase ${accent.text}`}>
          {leagueConfig.name} · Guest Mode
        </p>
        <h1 className="font-display mt-0.5 text-3xl font-bold uppercase sm:text-4xl">
          Try a prediction — no sign-in needed
        </h1>
      </div>

      <LeagueSubNav slug={leagueConfig.slug} />

      <div className="bk-panel mt-5 flex flex-wrap items-center justify-between gap-3 px-4 py-3 text-sm">
        <p className="text-bk-text-secondary">
          Share-only result — won&apos;t count on leaderboards.{" "}
          <Link
            href={`/predict/${slug}`}
            className={`font-semibold hover:underline ${accent.text}`}
          >
            Sign in first
          </Link>{" "}
          to save it and compete for real.
        </p>
      </div>

      <div className="mt-4">
        <PointsExplainer
          topBracketSize={
            season.championsLeagueSlots + season.europaLeagueSlots + season.conferenceLeagueSlots
          }
          relegationSize={season.directRelegationCount + season.playoffRelegationCount}
        />
      </div>

      <div className="mt-6">
        <GuestPredictionForm
          slug={slug}
          seasonId={season.id}
          initialTeams={initialTeams}
          awardTeams={awardTeams}
          popular={popular}
          zones={zones}
          accentBgClass={accent.bg}
        />
      </div>
    </main>
  );
}
