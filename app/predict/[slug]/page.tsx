import { notFound } from "next/navigation";
import { getLeague, LEAGUE_ACCENT_CLASSES } from "@/lib/leagues";
import { requireUser } from "@/lib/require-user";
import { prisma } from "@/lib/prisma";
import { formatSeasonYear } from "@/lib/format-season";
import { getPopularPlayerPicks } from "@/lib/popular-awards";
import { LeagueSubNav } from "@/components/league-subnav";
import { CountdownBanner } from "@/components/countdown-banner";
import { PointsExplainer } from "@/components/points-explainer";
import { PredictionBoard, type PredictionTeam } from "@/components/prediction-board";
import { AwardPicks, type AwardSelections } from "@/components/award-picks";
import type { PlayerOption } from "@/components/player-picker";
import type { TeamOption } from "@/components/team-picker";
import { CheckIcon } from "@/components/icons";

export default async function PredictPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const leagueConfig = getLeague(slug);
  if (!leagueConfig) notFound();

  const session = await requireUser(`/predict/${slug}`);
  const accent = LEAGUE_ACCENT_CLASSES[leagueConfig.slug];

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
          <h1 className="font-display mt-0.5 text-3xl font-bold uppercase">
            Predict the final table
          </h1>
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

  const [prediction, popular] = await Promise.all([
    prisma.prediction.findUnique({
      where: { userId_seasonId: { userId: session.user.id, seasonId: season.id } },
      include: {
        tableEntries: true,
        awards: { include: { player: { include: { currentTeam: true } }, team: true } },
      },
    }),
    getPopularPlayerPicks(season.id),
  ]);

  const teamsById = new Map(
    season.seasonTeams.map((seasonTeam) => [seasonTeam.teamId, seasonTeam.team]),
  );
  const orderedTeamIds =
    prediction && prediction.tableEntries.length > 0
      ? [...prediction.tableEntries]
          .sort((a, b) => a.predictedPosition - b.predictedPosition)
          .map((entry) => entry.teamId)
      : season.seasonTeams.map((seasonTeam) => seasonTeam.teamId);

  const initialTeams: PredictionTeam[] = orderedTeamIds
    .map((teamId) => teamsById.get(teamId))
    .filter((team): team is NonNullable<typeof team> => Boolean(team))
    .map((team) => ({
      id: team.id,
      name: team.name,
      shortName: team.shortName,
      crestUrl: team.crestUrl,
    }));

  const lockedAt = prediction?.lockedAt ?? null;
  const seasonClosed = new Date() >= season.predictionLockAt;
  const readOnly = seasonClosed;

  let readOnlyReason: string | undefined;
  if (seasonClosed) {
    readOnlyReason = lockedAt
      ? "Predictions are closed for this season — your locked-in prediction is final."
      : "Predictions closed before you locked one in for this season.";
  }

  const awardTeams: TeamOption[] = season.seasonTeams.map((seasonTeam) => ({
    id: seasonTeam.teamId,
    name: seasonTeam.team.name,
    crestUrl: seasonTeam.team.crestUrl,
  }));

  const selections: AwardSelections = {};
  for (const award of prediction?.awards ?? []) {
    if (award.player) {
      const option: PlayerOption = {
        id: award.player.id,
        name: award.player.name,
        teamName: award.player.currentTeam?.name ?? null,
        crestUrl: award.player.currentTeam?.crestUrl ?? null,
      };
      if (award.category === "GOLDEN_BOOT") selections.goldenBoot = option;
      else if (award.category === "MOST_ASSISTS") selections.mostAssists = option;
      else if (award.category === "YOUNG_PLAYER") selections.youngPlayer = option;
      else if (award.category === "EMERGING_PLAYER") selections.emergingPlayer = option;
    } else if (award.team) {
      const option: TeamOption = {
        id: award.team.id,
        name: award.team.name,
        crestUrl: award.team.crestUrl,
      };
      if (award.category === "SURPRISE_TEAM") selections.surpriseTeam = option;
      else if (award.category === "DISAPPOINTING_TEAM") selections.disappointingTeam = option;
    }
  }

  const awardsPickedCount = Object.keys(selections).length;
  const zones = {
    championsLeagueSlots: season.championsLeagueSlots,
    europaLeagueSlots: season.europaLeagueSlots,
    conferenceLeagueSlots: season.conferenceLeagueSlots,
    playoffRelegationCount: season.playoffRelegationCount,
    directRelegationCount: season.directRelegationCount,
  };

  return (
    <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-6 sm:py-8">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className={`border-l-4 ${accent.border} pl-4`}>
          <p className={`font-display text-xs font-bold tracking-widest uppercase ${accent.text}`}>
            {leagueConfig.name} · {formatSeasonYear(season.year)}
          </p>
          <h1 className="font-display mt-0.5 text-3xl font-bold uppercase sm:text-4xl">
            Predict the final table
          </h1>
        </div>
        {!seasonClosed && lockedAt && (
          <span className="border-bk-serie-a/35 bg-bk-serie-a/10 text-bk-serie-a inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-medium">
            <CheckIcon className="h-3.5 w-3.5" />
            Locked in · editable until deadline
          </span>
        )}
      </div>

      <LeagueSubNav slug={leagueConfig.slug} />

      <div className="mt-5 grid gap-3 lg:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)]">
        {!seasonClosed && <CountdownBanner lockAt={season.predictionLockAt.toISOString()} />}
        <div className={seasonClosed ? "lg:col-span-2" : ""}>
          <PointsExplainer
            topBracketSize={
              season.championsLeagueSlots + season.europaLeagueSlots + season.conferenceLeagueSlots
            }
            relegationSize={season.directRelegationCount + season.playoffRelegationCount}
          />
        </div>
      </div>

      {/* Desktop 2-column split: Table on the left, Awards on the right */}
      <div className="mt-6 grid items-start gap-6 lg:grid-cols-[minmax(0,1.2fr)_minmax(0,0.95fr)]">
        <section>
          <div className="mb-3 flex items-center justify-between">
            <h2 className="font-display text-bk-text text-lg font-bold tracking-wide uppercase">
              Final Table
            </h2>
            <span className="text-bk-text-muted text-xs">
              {initialTeams.length} clubs · drag to order
            </span>
          </div>
          <PredictionBoard
            seasonId={season.id}
            initialTeams={initialTeams}
            readOnly={readOnly}
            readOnlyReason={readOnlyReason}
            zones={zones}
            accentBgClass={accent.bg}
          />
        </section>

        <section className="lg:sticky lg:top-20">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="font-display text-bk-text text-lg font-bold tracking-wide uppercase">
              Award Predictions
            </h2>
            <span className="text-bk-text-muted text-xs tabular-nums">
              {awardsPickedCount}/6 picked
            </span>
          </div>
          <AwardPicks
            seasonId={season.id}
            teams={awardTeams}
            popular={popular}
            selections={selections}
            disabled={readOnly}
            layout="stack"
          />
        </section>
      </div>
    </main>
  );
}
