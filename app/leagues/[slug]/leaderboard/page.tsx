import Link from "next/link";
import { notFound } from "next/navigation";
import { requireUser } from "@/lib/require-user";
import { prisma } from "@/lib/prisma";
import { getLeague, LEAGUE_ACCENT_CLASSES } from "@/lib/leagues";
import { formatSeasonYear } from "@/lib/format-season";
import { computeRanks } from "@/lib/rank-predictions";
import { getMedalEmoji } from "@/lib/medals";
import { getDisplayName } from "@/lib/display-name";
import { LeagueSubNav } from "@/components/league-subnav";
import { ArrowRightIcon, TrophyIcon } from "@/components/icons";

export default async function LeaderboardPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const leagueConfig = getLeague(slug);
  if (!leagueConfig) notFound();
  const session = await requireUser(`/leagues/${slug}/leaderboard`);
  const accent = LEAGUE_ACCENT_CLASSES[leagueConfig.slug];

  const season = await prisma.season.findFirst({
    where: { league: { slug }, status: "FINALIZED" },
    orderBy: { year: "desc" },
  });

  if (!season) {
    return (
      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-6 sm:py-8">
        <div className={`border-l-4 ${accent.border} pl-4`}>
          <p className={`font-display text-xs font-bold tracking-widest uppercase ${accent.text}`}>
            {leagueConfig.name}
          </p>
          <h1 className="font-display mt-0.5 text-3xl font-bold uppercase sm:text-4xl">
            Final Leaderboard
          </h1>
        </div>
        <LeagueSubNav slug={leagueConfig.slug} />
        <div className="bk-panel mt-6 p-10 text-center">
          <TrophyIcon className="text-bk-text-muted mx-auto h-8 w-8" />
          <p className="font-display text-bk-text mt-3 text-xl font-bold uppercase">
            No finalized season yet
          </p>
          <p className="text-bk-text-secondary mx-auto mt-1 max-w-md text-sm">
            Final scores lock in once the season wraps. Check the live projected standings in the
            meantime.
          </p>
          <Link
            href={`/leagues/${slug}/live`}
            className={`font-display text-bk-bg mt-5 inline-flex items-center gap-1.5 rounded-xl px-5 py-2.5 text-sm font-bold tracking-wide uppercase transition-opacity hover:opacity-90 ${accent.bg}`}
          >
            View live table
            <ArrowRightIcon className="h-4 w-4" />
          </Link>
        </div>
      </main>
    );
  }

  // Guest predictions never enter the public leaderboard — this boundary is
  // structural (isGuest checked here), not a UI-level hide.
  const predictions = await prisma.prediction.findMany({
    where: { seasonId: season.id, isGuest: false, lockedAt: { not: null } },
    include: { user: true },
    orderBy: [{ finalScore: "desc" }, { finalExactBonusCount: "desc" }],
  });

  const ranked = computeRanks(
    predictions.map((prediction) => ({
      id: prediction.id,
      userId: prediction.userId,
      userName: prediction.user ? getDisplayName(prediction.user) : "Anonymous",
      score: prediction.finalScore ?? 0,
      exactBonusCount: prediction.finalExactBonusCount ?? 0,
    })),
  );

  const viewerIsRanked = Boolean(
    session?.user?.id && ranked.some((entry) => entry.userId === session.user.id),
  );
  const podium = ranked.length >= 3 ? ranked.slice(0, 3) : [];

  return (
    <main className="mx-auto w-full max-w-4xl flex-1 px-4 py-6 sm:py-8">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className={`border-l-4 ${accent.border} pl-4`}>
          <p className={`font-display text-xs font-bold tracking-widest uppercase ${accent.text}`}>
            {leagueConfig.name} · {formatSeasonYear(season.year)}
          </p>
          <h1 className="font-display mt-0.5 text-3xl font-bold uppercase sm:text-4xl">
            Final Leaderboard
          </h1>
        </div>
        {viewerIsRanked && (
          <Link
            href={`/leagues/${slug}/recap`}
            className="font-display border-bk-champion/40 bg-bk-champion/12 text-bk-champion hover:bg-bk-champion/20 inline-flex items-center gap-1.5 rounded-xl border px-4 py-2 text-xs font-bold tracking-wider uppercase transition-colors"
          >
            <TrophyIcon className="h-3.5 w-3.5" />
            See my recap
          </Link>
        )}
      </div>

      <LeagueSubNav slug={leagueConfig.slug} />

      {ranked.length === 0 ? (
        <div className="bk-panel mt-6 p-8 text-center">
          <p className="text-bk-text-secondary text-sm">
            No locked predictions for this season — nobody locked one in before the deadline.
          </p>
        </div>
      ) : (
        <>
          {podium.length === 3 && (
            <div className="mt-6 grid grid-cols-3 gap-2.5 sm:gap-3">
              {podium.map((entry) => {
                const isFirst = entry.rank === 1;
                const isSecond = entry.rank === 2;
                const frameClass = isFirst
                  ? "border-bk-champion/45 bg-bk-champion/[0.08]"
                  : isSecond
                    ? "border-slate-300/35 bg-slate-300/[0.05]"
                    : "border-amber-600/35 bg-amber-600/[0.06]";
                return (
                  <div
                    key={entry.id}
                    className={`rounded-xl border p-3 text-center sm:p-4 ${frameClass}`}
                  >
                    <p className="text-xl sm:text-2xl">
                      {getMedalEmoji(entry.rank) ?? `#${entry.rank}`}
                    </p>
                    <p className="mt-1.5 truncate text-xs font-semibold sm:text-sm">
                      {entry.userName}
                    </p>
                    <p className="font-display mt-1 text-2xl font-bold tabular-nums sm:text-3xl">
                      {entry.score}
                    </p>
                    <p className="text-bk-text-muted text-[10px] tracking-wider uppercase">
                      {entry.exactBonusCount} exact
                    </p>
                  </div>
                );
              })}
            </div>
          )}

          <div className="bk-panel mt-6 overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full min-w-[420px] border-collapse text-sm">
                <thead>
                  <tr className="bg-bk-surface-raised border-bk-border text-bk-text-muted border-b text-left text-[11px] font-semibold tracking-wider uppercase">
                    <th className="w-16 px-4 py-2.5">Rank</th>
                    <th className="px-4 py-2.5">Predictor</th>
                    <th className="px-4 py-2.5 text-right">Exact</th>
                    <th className="px-4 py-2.5 text-right">Score</th>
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
                          {getMedalEmoji(entry.rank) ?? entry.rank}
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
        </>
      )}
    </main>
  );
}
