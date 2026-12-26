import Link from "next/link";
import { notFound } from "next/navigation";
import { requireUser } from "@/lib/require-user";
import { prisma } from "@/lib/prisma";
import { formatSeasonYear } from "@/lib/format-season";
import { getFriendLeagueScores } from "@/lib/friend-league-leaderboard";
import { computeRanks } from "@/lib/rank-predictions";
import { getMedalEmoji } from "@/lib/medals";
import { computeAccuracy, parseScoreBreakdown } from "@/lib/prediction-accuracy";
import { ArrowLeftIcon, TrophyIcon } from "@/components/icons";

export default async function FriendLeagueRecapPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const session = await requireUser(`/friend-leagues/${id}/recap`);

  const friendLeague = await prisma.friendLeague.findUnique({
    where: { id },
    include: {
      seasons: { include: { season: { include: { league: true } } } },
      members: true,
    },
  });
  if (!friendLeague) notFound();

  const isMember = friendLeague.members.some((member) => member.userId === session.user.id);
  if (!isMember) notFound();

  const scores = await getFriendLeagueScores(friendLeague.id);
  const ranked = computeRanks(
    scores.map((memberScore) => ({
      ...memberScore,
      score: memberScore.totalScore,
      exactBonusCount: memberScore.totalExactBonusCount,
    })),
  );
  const myEntry = ranked.find((entry) => entry.userId === session.user.id);

  const scopeLabel = friendLeague.seasons
    .map(
      (friendLeagueSeason) =>
        `${friendLeagueSeason.season.league.name} ${formatSeasonYear(friendLeagueSeason.season.year)}`,
    )
    .join(", ");

  if (!myEntry) {
    return (
      <main className="mx-auto w-full max-w-2xl flex-1 px-4 py-6 sm:py-10">
        <Link
          href={`/friend-leagues/${friendLeague.id}`}
          className="text-bk-text-secondary hover:text-bk-text mb-4 inline-flex items-center gap-1.5 text-xs font-medium"
        >
          <ArrowLeftIcon className="h-3.5 w-3.5" />
          Back to {friendLeague.name}
        </Link>
        <div className="bk-panel p-10 text-center">
          <h1 className="font-display text-2xl font-bold uppercase">No recap for you yet</h1>
          <p className="text-bk-text-secondary mt-2 text-sm">
            You haven&apos;t locked in a prediction for any season {friendLeague.name} is scoped to.
          </p>
        </div>
      </main>
    );
  }

  const myPredictions = await prisma.prediction.findMany({
    where: {
      userId: session.user.id,
      isGuest: false,
      seasonId: {
        in: friendLeague.seasons.map((friendLeagueSeason) => friendLeagueSeason.seasonId),
      },
    },
  });

  let totalCorrect = 0;
  let totalPredictable = 0;
  let anyUnfinalized = false;

  for (const friendLeagueSeason of friendLeague.seasons) {
    if (friendLeagueSeason.season.status !== "FINALIZED") {
      anyUnfinalized = true;
      continue;
    }
    const prediction = myPredictions.find(
      (candidate) => candidate.seasonId === friendLeagueSeason.seasonId,
    );
    const breakdown = prediction ? parseScoreBreakdown(prediction.finalScoreBreakdown) : null;
    if (!breakdown) continue;

    const accuracy = computeAccuracy(breakdown, {
      topBracketSize:
        friendLeagueSeason.season.championsLeagueSlots +
        friendLeagueSeason.season.europaLeagueSlots +
        friendLeagueSeason.season.conferenceLeagueSlots,
      relegationSize:
        friendLeagueSeason.season.directRelegationCount +
        friendLeagueSeason.season.playoffRelegationCount,
    });
    totalCorrect += accuracy.correct;
    totalPredictable += accuracy.total;
  }

  const medal = getMedalEmoji(myEntry.rank);
  const isChampion = myEntry.rank === 1;
  const accuracyPct =
    totalPredictable > 0 ? Math.round((totalCorrect / totalPredictable) * 100) : null;

  return (
    <main className="mx-auto w-full max-w-2xl flex-1 px-4 py-6 sm:py-10">
      <Link
        href={`/friend-leagues/${friendLeague.id}`}
        className="text-bk-text-secondary hover:text-bk-text mb-4 inline-flex items-center gap-1.5 text-xs font-medium transition-colors"
      >
        <ArrowLeftIcon className="h-3.5 w-3.5" />
        Back to {friendLeague.name}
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
          <p className="text-bk-text-secondary font-display text-xs font-bold tracking-widest uppercase">
            {friendLeague.name} · {scopeLabel}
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
              <p className="font-display mt-1 text-4xl font-bold tabular-nums">
                {myEntry.totalScore}
              </p>
            </div>
            <div className="bg-bk-surface-raised border-bk-border rounded-xl border p-4">
              <p className="text-bk-text-muted text-[11px] font-semibold tracking-wider uppercase">
                Accuracy
              </p>
              <p className="font-display mt-1 text-4xl font-bold tabular-nums">
                {totalPredictable > 0 ? `${totalCorrect}/${totalPredictable}` : "—"}
              </p>
            </div>
          </div>

          {accuracyPct !== null && (
            <div className="mt-4">
              <div className="bg-bk-surface-elevated h-2 w-full overflow-hidden rounded-full">
                <div
                  className={`h-full rounded-full ${isChampion ? "bg-bk-champion" : "bg-bk-serie-a"}`}
                  style={{ width: `${accuracyPct}%` }}
                />
              </div>
              <p className="text-bk-text-muted mt-1.5 text-xs tabular-nums">
                {accuracyPct}% hit rate
              </p>
            </div>
          )}

          {anyUnfinalized && (
            <p className="text-bk-text-muted mt-4 text-xs">
              Accuracy only counts finalized seasons — some in this league&apos;s scope are still
              running.
            </p>
          )}
        </div>
      </div>
    </main>
  );
}
