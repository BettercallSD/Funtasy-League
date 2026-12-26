import Link from "next/link";
import { notFound } from "next/navigation";
import { requireUser } from "@/lib/require-user";
import { prisma } from "@/lib/prisma";
import { getLeague, LEAGUE_ACCENT_CLASSES } from "@/lib/leagues";
import { formatSeasonYear } from "@/lib/format-season";
import { computeRanks } from "@/lib/rank-predictions";
import { getMedalEmoji } from "@/lib/medals";
import { computeAccuracy, parseScoreBreakdown } from "@/lib/prediction-accuracy";
import { LeagueSubNav } from "@/components/league-subnav";
import { ArrowLeftIcon, TrophyIcon } from "@/components/icons";

export default async function LeagueRecapPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const leagueConfig = getLeague(slug);
  if (!leagueConfig) notFound();
  const accent = LEAGUE_ACCENT_CLASSES[leagueConfig.slug];

  const session = await requireUser(`/leagues/${slug}/recap`);

  const season = await prisma.season.findFirst({
    where: { league: { slug }, status: "FINALIZED" },
    orderBy: { year: "desc" },
  });

  if (!season) {
    return (
      <main className="mx-auto w-full max-w-4xl flex-1 px-4 py-6 sm:py-8">
        <LeagueSubNav slug={leagueConfig.slug} />
        <div className="bk-panel mt-6 p-10 text-center">
          <h1 className="font-display text-2xl font-bold uppercase">No recap yet</h1>
          <p className="text-bk-text-secondary mt-2 text-sm">
            {leagueConfig.name} hasn&apos;t finished a season yet — check back once one&apos;s
            finalized.
          </p>
        </div>
      </main>
    );
  }

  const predictions = await prisma.prediction.findMany({
    where: { seasonId: season.id, isGuest: false, lockedAt: { not: null } },
  });

  const ranked = computeRanks(
    predictions.map((prediction) => ({
      id: prediction.id,
      userId: prediction.userId,
      score: prediction.finalScore ?? 0,
      exactBonusCount: prediction.finalExactBonusCount ?? 0,
    })),
  );

  const myEntry = ranked.find((entry) => entry.userId === session.user.id);
  const myPrediction = predictions.find((prediction) => prediction.userId === session.user.id);

  if (!myEntry || !myPrediction) {
    return (
      <main className="mx-auto w-full max-w-4xl flex-1 px-4 py-6 sm:py-8">
        <LeagueSubNav slug={leagueConfig.slug} />
        <div className="bk-panel mt-6 p-10 text-center">
          <h1 className="font-display text-2xl font-bold uppercase">No recap for you here</h1>
          <p className="text-bk-text-secondary mt-2 text-sm">
            You didn&apos;t lock in a prediction for {leagueConfig.name}{" "}
            {formatSeasonYear(season.year)}.
          </p>
        </div>
      </main>
    );
  }

  const breakdown = parseScoreBreakdown(myPrediction.finalScoreBreakdown);
  const accuracy = breakdown
    ? computeAccuracy(breakdown, {
        topBracketSize:
          season.championsLeagueSlots + season.europaLeagueSlots + season.conferenceLeagueSlots,
        relegationSize: season.directRelegationCount + season.playoffRelegationCount,
      })
    : null;

  const medal = getMedalEmoji(myEntry.rank);
  const isChampion = myEntry.rank === 1;
  const accuracyPct =
    accuracy && accuracy.total > 0 ? Math.round((accuracy.correct / accuracy.total) * 100) : null;

  return (
    <main className="mx-auto w-full max-w-2xl flex-1 px-4 py-6 sm:py-10">
      <Link
        href={`/leagues/${slug}/leaderboard`}
        className="text-bk-text-secondary hover:text-bk-text mb-4 inline-flex items-center gap-1.5 text-xs font-medium transition-colors"
      >
        <ArrowLeftIcon className="h-3.5 w-3.5" />
        Full leaderboard
      </Link>

      <div
        className={`relative overflow-hidden rounded-2xl border p-8 text-center shadow-2xl shadow-black/50 ${
          isChampion
            ? "border-bk-champion/50 from-bk-champion/15 via-bk-surface to-bk-surface bg-gradient-to-b"
            : "border-bk-border-strong bg-bk-surface"
        }`}
      >
        <div className="bk-pitch-grid pointer-events-none absolute inset-0 opacity-40" />
        <div className="relative">
          <p className={`font-display text-xs font-bold tracking-widest uppercase ${accent.text}`}>
            {leagueConfig.name} · {formatSeasonYear(season.year)}
          </p>

          <div className="mt-4 flex justify-center">
            {isChampion ? (
              <div className="bg-bk-champion/20 border-bk-champion/40 text-bk-champion flex h-16 w-16 items-center justify-center rounded-2xl border">
                <TrophyIcon className="h-8 w-8" />
              </div>
            ) : medal ? (
              <span className="text-5xl">{medal}</span>
            ) : (
              <span className="font-display bg-bk-surface-elevated border-bk-border-strong inline-flex h-16 min-w-[64px] items-center justify-center rounded-2xl border px-3 text-3xl font-bold tabular-nums">
                #{myEntry.rank}
              </span>
            )}
          </div>

          {isChampion ? (
            <h1 className="font-display text-bk-champion mt-4 text-3xl leading-tight font-bold uppercase sm:text-4xl">
              🏆 {session.user.name} IS THE FUNTASY LEAGUE CHAMPION
            </h1>
          ) : medal ? (
            <h1 className="font-display mt-4 text-3xl font-bold uppercase">
              {medal} {session.user.name} finished #{myEntry.rank}
            </h1>
          ) : (
            <h1 className="font-display mt-4 text-3xl font-bold uppercase">
              {session.user.name}, you finished #{myEntry.rank} of {ranked.length}
            </h1>
          )}

          <div className="mt-8 grid grid-cols-2 gap-3">
            <div className="bg-bk-surface-raised border-bk-border rounded-xl border p-4">
              <p className="text-bk-text-muted text-[11px] font-semibold tracking-wider uppercase">
                Total Score
              </p>
              <p className="font-display mt-1 text-4xl font-bold tabular-nums">{myEntry.score}</p>
            </div>
            <div className="bg-bk-surface-raised border-bk-border rounded-xl border p-4">
              <p className="text-bk-text-muted text-[11px] font-semibold tracking-wider uppercase">
                Accuracy
              </p>
              <p className="font-display mt-1 text-4xl font-bold tabular-nums">
                {accuracy ? `${accuracy.correct}/${accuracy.total}` : "—"}
              </p>
            </div>
          </div>

          {accuracyPct !== null && (
            <div className="mt-4">
              <div className="bg-bk-surface-elevated h-2 w-full overflow-hidden rounded-full">
                <div
                  className={`h-full rounded-full ${isChampion ? "bg-bk-champion" : accent.bg}`}
                  style={{ width: `${accuracyPct}%` }}
                />
              </div>
              <p className="text-bk-text-muted mt-1.5 text-xs tabular-nums">
                {accuracyPct}% hit rate
              </p>
            </div>
          )}
        </div>
      </div>
    </main>
  );
}
