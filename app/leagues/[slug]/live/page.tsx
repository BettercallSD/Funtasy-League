import Link from "next/link";
import { notFound } from "next/navigation";
import { requireUser } from "@/lib/require-user";
import { prisma } from "@/lib/prisma";
import { getLeague, LEAGUE_ACCENT_CLASSES } from "@/lib/leagues";
import { formatSeasonYear } from "@/lib/format-season";
import { computeRanks } from "@/lib/rank-predictions";
import { getDisplayName } from "@/lib/display-name";
import { LeagueSubNav } from "@/components/league-subnav";
import { ClockIcon, FlameIcon } from "@/components/icons";

export default async function LivePredictionLeaguePage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const leagueConfig = getLeague(slug);
  if (!leagueConfig) notFound();
  const session = await requireUser(`/leagues/${slug}/live`);
  const accent = LEAGUE_ACCENT_CLASSES[leagueConfig.slug];

  const season = await prisma.season.findFirst({
    where: { league: { slug }, status: { not: "FINALIZED" } },
    orderBy: { year: "desc" },
    include: { snapshot: true },
  });

  if (!season) {
    return (
      <main className="mx-auto w-full max-w-4xl flex-1 px-4 py-6 sm:py-8">
        <div className={`border-l-4 ${accent.border} pl-4`}>
          <p className={`font-display text-xs font-bold tracking-widest uppercase ${accent.text}`}>
            {leagueConfig.name}
          </p>
          <h1 className="font-display mt-0.5 text-3xl font-bold uppercase sm:text-4xl">
            Live Prediction League
          </h1>
        </div>
        <LeagueSubNav slug={leagueConfig.slug} />
        <div className="bk-panel mt-6 p-10 text-center">
          <FlameIcon className="text-bk-text-muted mx-auto h-8 w-8" />
          <p className="text-bk-text-secondary mt-3 text-sm">
            No season is open right now — check the{" "}
            <Link
              href={`/leagues/${slug}/leaderboard`}
              className={`font-semibold hover:underline ${accent.text}`}
            >
              final leaderboard
            </Link>{" "}
            for past seasons instead.
          </p>
        </div>
      </main>
    );
  }

  const predictions = await prisma.prediction.findMany({
    where: { seasonId: season.id, isGuest: false, lockedAt: { not: null } },
    include: { user: true },
    orderBy: [{ projectedScore: "desc" }, { projectedExactBonusCount: "desc" }],
  });

  const ranked = computeRanks(
    predictions.map((prediction) => ({
      id: prediction.id,
      userId: prediction.userId,
      userName: prediction.user ? getDisplayName(prediction.user) : "Anonymous",
      score: prediction.projectedScore ?? 0,
      exactBonusCount: prediction.projectedExactBonusCount ?? 0,
    })),
  );

  return (
    <main className="mx-auto w-full max-w-4xl flex-1 px-4 py-6 sm:py-8">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className={`border-l-4 ${accent.border} pl-4`}>
          <p className={`font-display text-xs font-bold tracking-widest uppercase ${accent.text}`}>
            {leagueConfig.name} · {formatSeasonYear(season.year)}
          </p>
          <h1 className="font-display mt-0.5 flex items-center gap-2 text-3xl font-bold uppercase sm:text-4xl">
            <FlameIcon className="text-bk-la-liga h-7 w-7" />
            Live Prediction League
          </h1>
        </div>
        <span className="border-bk-serie-a/35 bg-bk-serie-a/10 text-bk-serie-a inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-semibold tracking-wider uppercase">
          <span className="bg-bk-serie-a h-1.5 w-1.5 animate-pulse rounded-full" />
          Live Projected
        </span>
      </div>

      <LeagueSubNav slug={leagueConfig.slug} />

      <div className="bk-panel text-bk-text-secondary mt-5 flex items-center gap-2.5 px-4 py-3 text-xs">
        <ClockIcon className="text-bk-text-muted h-4 w-4 shrink-0" />
        <span>
          {season.snapshot
            ? `Scored as if the season ended right now · last synced ${season.snapshot.fetchedAt.toLocaleString()}.`
            : "Standings haven't synced yet — projected scores appear after the first sync."}
        </span>
      </div>

      {ranked.length === 0 ? (
        <div className="bk-panel mt-6 p-10 text-center">
          <p className="text-bk-text-secondary text-sm">
            No locked predictions yet — be the first to lock one in.
          </p>
          <Link
            href={`/predict/${slug}`}
            className={`font-display text-bk-bg mt-4 inline-block rounded-xl px-5 py-2.5 text-xs font-bold tracking-wide uppercase ${accent.bg}`}
          >
            Predict the table
          </Link>
        </div>
      ) : (
        <div className="bk-panel mt-5 overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[420px] border-collapse text-sm">
              <thead>
                <tr className="bg-bk-surface-raised border-bk-border text-bk-text-muted border-b text-left text-[11px] font-semibold tracking-wider uppercase">
                  <th className="w-16 px-4 py-2.5">Rank</th>
                  <th className="px-4 py-2.5">Predictor</th>
                  <th className="px-4 py-2.5 text-right">Exact</th>
                  <th className="px-4 py-2.5 text-right">Projected</th>
                </tr>
              </thead>
              <tbody className="divide-bk-border divide-y">
                {ranked.map((entry) => {
                  const isMe = entry.userId === session?.user?.id;
                  return (
                    <tr
                      key={entry.id}
                      className={`transition-colors ${
                        isMe ? `${accent.softBg}` : "bg-bk-surface hover:bg-bk-surface-raised"
                      }`}
                    >
                      <td className="font-display px-4 py-3 text-base font-bold tabular-nums">
                        {entry.rank}
                      </td>
                      <td className="px-4 py-3 font-medium">
                        <span className="flex items-center gap-2">
                          <span className="truncate">{entry.userName}</span>
                          {isMe && (
                            <span
                              className={`font-display rounded px-1.5 py-0.5 text-[10px] font-bold tracking-wider uppercase ${accent.softBg} ${accent.text}`}
                            >
                              You
                            </span>
                          )}
                        </span>
                      </td>
                      <td className="text-bk-text-secondary px-4 py-3 text-right tabular-nums">
                        {entry.exactBonusCount > 0 ? (
                          <span className="bg-bk-surface-elevated rounded px-1.5 py-0.5 text-xs font-medium">
                            +{entry.exactBonusCount}
                          </span>
                        ) : (
                          "—"
                        )}
                      </td>
                      <td className="font-display px-4 py-3 text-right text-lg font-bold tabular-nums">
                        {entry.score}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </main>
  );
}
