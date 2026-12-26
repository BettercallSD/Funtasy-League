import Link from "next/link";
import { notFound } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { getLeague, LEAGUE_ACCENT_CLASSES } from "@/lib/leagues";
import { formatSeasonYear } from "@/lib/format-season";
import { getRatingWindow } from "@/lib/match-ratings";
import { LeagueSubNav } from "@/components/league-subnav";
import { StarIcon } from "@/components/icons";

export default async function LeagueMatchesPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const leagueConfig = getLeague(slug);
  if (!leagueConfig) notFound();
  const accent = LEAGUE_ACCENT_CLASSES[leagueConfig.slug];

  const season = await prisma.season.findFirst({
    where: { league: { slug }, status: { not: "FINALIZED" } },
    orderBy: { year: "desc" },
  });

  const matches = season
    ? await prisma.match.findMany({
        where: { seasonId: season.id, status: "FINISHED" },
        orderBy: { kickoffAt: "desc" },
        take: 40,
        include: { homeTeam: true, awayTeam: true, _count: { select: { ratings: true } } },
      })
    : [];

  return (
    <main className="mx-auto w-full max-w-4xl flex-1 px-4 py-6 sm:py-8">
      <div className={`border-l-4 ${accent.border} pl-4`}>
        <p className={`font-display text-xs font-bold tracking-widest uppercase ${accent.text}`}>
          {leagueConfig.name}
          {season ? ` · ${formatSeasonYear(season.year)}` : ""}
        </p>
        <h1 className="font-display mt-0.5 text-3xl font-bold uppercase sm:text-4xl">
          Match Ratings
        </h1>
        <p className="text-bk-text-secondary mt-1 text-sm">
          Score starters, subs who came on, and both managers from 1–10.
        </p>
      </div>

      <LeagueSubNav slug={leagueConfig.slug} />

      {matches.length === 0 ? (
        <div className="bk-panel mt-6 p-10 text-center">
          <StarIcon className="text-bk-text-muted mx-auto h-8 w-8" />
          <p className="text-bk-text-secondary mt-3 text-sm">
            No finished matches synced yet — check back after the next round of fixtures.
          </p>
        </div>
      ) : (
        <ul className="bk-panel divide-bk-border mt-6 divide-y overflow-hidden">
          {matches.map((match) => {
            const open = getRatingWindow(match) === "open";
            return (
              <li key={match.id}>
                <Link
                  href={`/matches/${match.id}`}
                  className="bg-bk-surface hover:bg-bk-surface-raised flex items-center gap-3 px-4 py-3.5 transition-colors sm:gap-4"
                >
                  <div className="text-bk-text-muted hidden w-20 shrink-0 text-xs sm:block">
                    <span className="text-bk-text-secondary block font-medium">
                      {match.matchday ? `MD${match.matchday}` : "FT"}
                    </span>
                    <span className="tabular-nums">
                      {match.kickoffAt.toISOString().slice(0, 10)}
                    </span>
                  </div>

                  <div className="grid min-w-0 flex-1 grid-cols-[1fr_auto_1fr] items-center gap-2.5 text-sm">
                    <span className="flex min-w-0 items-center justify-end gap-2">
                      <span className="truncate text-right font-medium">{match.homeTeam.name}</span>
                      {match.homeTeam.crestUrl && (
                        // eslint-disable-next-line @next/next/no-img-element -- external club crest
                        <img
                          src={match.homeTeam.crestUrl}
                          alt=""
                          width={22}
                          height={22}
                          className="h-5.5 w-5.5 shrink-0 object-contain"
                        />
                      )}
                    </span>

                    <span className="bg-bk-surface-elevated border-bk-border font-display min-w-[58px] rounded-md border px-2.5 py-1 text-center text-base font-bold tabular-nums">
                      {match.homeScore ?? "-"} – {match.awayScore ?? "-"}
                    </span>

                    <span className="flex min-w-0 items-center gap-2">
                      {match.awayTeam.crestUrl && (
                        // eslint-disable-next-line @next/next/no-img-element -- external club crest
                        <img
                          src={match.awayTeam.crestUrl}
                          alt=""
                          width={22}
                          height={22}
                          className="h-5.5 w-5.5 shrink-0 object-contain"
                        />
                      )}
                      <span className="truncate font-medium">{match.awayTeam.name}</span>
                    </span>
                  </div>

                  <div className="flex shrink-0 flex-col items-end gap-1">
                    <span
                      className={`font-display rounded-md border px-2.5 py-0.5 text-[11px] font-bold tracking-wide uppercase ${
                        open
                          ? `${accent.softBg} ${accent.text} ${accent.softBorder}`
                          : "border-bk-border bg-bk-surface-raised text-bk-text-muted"
                      }`}
                    >
                      {open ? "Rate now" : "Closed"}
                    </span>
                    <span className="text-bk-text-muted text-[10px] tabular-nums">
                      {match._count.ratings} votes
                    </span>
                  </div>
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </main>
  );
}
