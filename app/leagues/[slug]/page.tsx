import Link from "next/link";
import { notFound } from "next/navigation";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { getLeague, LEAGUE_ACCENT_CLASSES, type LeagueSlug } from "@/lib/leagues";
import { formatSeasonYear } from "@/lib/format-season";
import { getRatingWindow } from "@/lib/match-ratings";
import { LeagueSubNav } from "@/components/league-subnav";
import { CountdownBanner } from "@/components/countdown-banner";
import {
  ArrowRightIcon,
  CheckIcon,
  FlameIcon,
  ListOrderedIcon,
  LockIcon,
  StarIcon,
  TrophyIcon,
} from "@/components/icons";

const NEEDS_LIGHT_BADGE = new Set<LeagueSlug>(["premier-league", "ligue-1"]);

export default async function LeaguePage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const league = getLeague(slug);
  if (!league) notFound();

  const session = await auth();
  const accent = LEAGUE_ACCENT_CLASSES[league.slug];

  const season = await prisma.season.findFirst({
    where: { league: { slug } },
    orderBy: { year: "desc" },
    include: {
      seasonTeams: { include: { team: true }, orderBy: { team: { name: "asc" } } },
    },
  });

  const [recentMatches, myPrediction] = await Promise.all([
    season
      ? prisma.match.findMany({
          where: { seasonId: season.id, status: "FINISHED" },
          orderBy: { kickoffAt: "desc" },
          take: 5,
          include: { homeTeam: true, awayTeam: true, _count: { select: { ratings: true } } },
        })
      : Promise.resolve([]),
    season && session?.user?.id
      ? prisma.prediction.findUnique({
          where: { userId_seasonId: { userId: session.user.id, seasonId: season.id } },
          select: { lockedAt: true, updatedAt: true },
        })
      : Promise.resolve(null),
  ]);

  const seasonClosed = season ? new Date() >= season.predictionLockAt : false;
  const isFinalized = season?.status === "FINALIZED";
  const topBracket = season
    ? season.championsLeagueSlots + season.europaLeagueSlots + season.conferenceLeagueSlots
    : 0;
  const relegationTotal = season ? season.directRelegationCount + season.playoffRelegationCount : 0;

  return (
    <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-6 sm:py-8">
      {/* League Broadcast Header */}
      <section className="bk-panel relative overflow-hidden p-5 sm:p-7">
        <div
          className={`pointer-events-none absolute inset-0 bg-gradient-to-br ${accent.heroGlow}`}
        />
        <div className="bk-pitch-grid pointer-events-none absolute inset-0 opacity-60" />

        <div className="relative flex flex-col gap-5 md:flex-row md:items-center md:justify-between">
          <div className="flex items-center gap-4 sm:gap-5">
            <div
              className={`flex h-16 w-16 shrink-0 items-center justify-center rounded-2xl border shadow-lg sm:h-20 sm:w-20 ${
                NEEDS_LIGHT_BADGE.has(league.slug)
                  ? "border-white/20 bg-slate-100 p-2.5"
                  : "border-bk-border-strong bg-bk-surface-raised p-2.5"
              }`}
            >
              {/* eslint-disable-next-line @next/next/no-img-element -- external competition emblem */}
              <img
                src={league.logoUrl}
                alt={league.name}
                className="h-full w-full object-contain"
              />
            </div>

            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <span
                  className={`font-display text-xs font-bold tracking-widest uppercase ${accent.text}`}
                >
                  {season ? formatSeasonYear(season.year) : "Season Setup"}
                </span>
                {season && (
                  <span
                    className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-bold tracking-wider uppercase ${
                      isFinalized
                        ? "border-bk-champion/40 bg-bk-champion/12 text-bk-champion"
                        : seasonClosed
                          ? "border-bk-border-strong bg-bk-surface-elevated text-bk-text-secondary"
                          : "border-bk-serie-a/40 bg-bk-serie-a/12 text-bk-serie-a"
                    }`}
                  >
                    <span
                      className={`h-1.5 w-1.5 rounded-full ${
                        isFinalized
                          ? "bg-bk-champion"
                          : seasonClosed
                            ? "bg-bk-text-muted"
                            : "bg-bk-serie-a animate-pulse"
                      }`}
                    />
                    {isFinalized ? "Finalized" : seasonClosed ? "Locked" : "Open"}
                  </span>
                )}
              </div>
              <h1 className="font-display text-bk-text mt-0.5 text-3xl leading-none font-bold tracking-tight uppercase sm:text-5xl">
                {league.name}
              </h1>
              <p className="text-bk-text-secondary mt-2 max-w-xl text-sm">
                Call every finish from champion to relegated, lock in six awards, and prove who
                actually knows ball.
              </p>
            </div>
          </div>

          <div className="flex shrink-0 flex-col gap-2 sm:flex-row md:flex-col lg:flex-row">
            <Link
              href={`/predict/${league.slug}`}
              className={`font-display text-bk-bg inline-flex items-center justify-center gap-2 rounded-xl px-5 py-3 text-sm font-bold tracking-wide uppercase transition-opacity hover:opacity-90 ${accent.bg}`}
            >
              <ListOrderedIcon className="h-4 w-4" />
              {myPrediction?.lockedAt ? "Edit prediction" : "Predict the table"}
            </Link>
            {!session?.user && (
              <Link
                href={`/guest/predict/${league.slug}`}
                className="font-display border-bk-border-strong bg-bk-surface-raised text-bk-text hover:bg-bk-surface-elevated inline-flex items-center justify-center gap-2 rounded-xl border px-4 py-3 text-sm font-semibold tracking-wide uppercase transition-colors"
              >
                Try as guest
                <ArrowRightIcon className="h-3.5 w-3.5" />
              </Link>
            )}
          </div>
        </div>

        {/* Season Format Strip */}
        {season && (
          <div className="border-bk-border relative mt-6 flex flex-wrap items-center gap-2 border-t pt-4">
            <span className="bg-bk-surface-raised border-bk-border text-bk-text-secondary inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs">
              <span className="font-display text-bk-text text-sm font-bold tabular-nums">
                {season.seasonTeams.length || season.teamCount}
              </span>
              clubs
            </span>
            <span className="bg-bk-ucl/10 border-bk-ucl/25 text-bk-text-secondary inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs">
              <span className="bg-bk-ucl h-2 w-2 rounded-full" />
              <span className="font-display text-bk-text text-sm font-bold tabular-nums">
                {season.championsLeagueSlots}
              </span>
              UCL
            </span>
            {season.europaLeagueSlots > 0 && (
              <span className="bg-bk-uel/10 border-bk-uel/25 text-bk-text-secondary inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs">
                <span className="bg-bk-uel h-2 w-2 rounded-full" />
                <span className="font-display text-bk-text text-sm font-bold tabular-nums">
                  {season.europaLeagueSlots}
                </span>
                UEL
              </span>
            )}
            {season.conferenceLeagueSlots > 0 && (
              <span className="bg-bk-uecl/10 border-bk-uecl/25 text-bk-text-secondary inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs">
                <span className="bg-bk-uecl h-2 w-2 rounded-full" />
                <span className="font-display text-bk-text text-sm font-bold tabular-nums">
                  {season.conferenceLeagueSlots}
                </span>
                UECL
              </span>
            )}
            <span className="bg-bk-relegation/10 border-bk-relegation/25 text-bk-text-secondary inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs">
              <span className="bg-bk-relegation h-2 w-2 rounded-full" />
              <span className="font-display text-bk-text text-sm font-bold tabular-nums">
                {relegationTotal}
              </span>
              Relegated
            </span>
            {topBracket > 0 && (
              <span className="text-bk-text-muted ml-auto hidden text-xs sm:inline">
                Top-bracket N = {topBracket}
              </span>
            )}
            {session?.user && (
              <span
                className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-medium ${
                  myPrediction?.lockedAt
                    ? "border-bk-serie-a/35 bg-bk-serie-a/10 text-bk-serie-a"
                    : "border-bk-border-strong bg-bk-surface-raised text-bk-text-secondary"
                } ${topBracket > 0 ? "" : "ml-auto"}`}
              >
                {myPrediction?.lockedAt ? (
                  <>
                    <CheckIcon className="h-3.5 w-3.5" />
                    Prediction locked in
                  </>
                ) : myPrediction ? (
                  <>
                    <LockIcon className="h-3 w-3" />
                    Draft saved — lock it in
                  </>
                ) : (
                  "No prediction yet"
                )}
              </span>
            )}
          </div>
        )}
      </section>

      <LeagueSubNav slug={league.slug} />

      {season && !seasonClosed && !isFinalized && (
        <div className="mt-5">
          <CountdownBanner lockAt={season.predictionLockAt.toISOString()} />
        </div>
      )}

      {/* Action Bento Grid */}
      <section className="mt-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Link
          href={`/predict/${league.slug}`}
          className={`group bk-panel hover:bg-bk-surface-raised relative flex flex-col justify-between overflow-hidden p-5 transition-all hover:-translate-y-0.5 ${accent.border} border-l-2`}
        >
          <div>
            <div
              className={`inline-flex h-9 w-9 items-center justify-center rounded-lg ${accent.softBg} ${accent.text}`}
            >
              <ListOrderedIcon className="h-4.5 w-4.5" />
            </div>
            <h2 className="font-display text-bk-text mt-4 text-xl font-bold uppercase">
              Full Table
            </h2>
            <p className="text-bk-text-secondary mt-1 text-xs leading-relaxed">
              Drag every club from 1st to last plus six end-of-season award picks.
            </p>
          </div>
          <span
            className={`font-display mt-4 inline-flex items-center gap-1 text-xs font-bold tracking-wider uppercase ${accent.text}`}
          >
            {myPrediction?.lockedAt ? "Review picks" : "Make picks"}
            <ArrowRightIcon className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" />
          </span>
        </Link>

        <Link
          href={`/leagues/${league.slug}/live`}
          className="group bk-panel hover:bg-bk-surface-raised hover:border-bk-border-strong flex flex-col justify-between p-5 transition-all hover:-translate-y-0.5"
        >
          <div>
            <div className="bg-bk-la-liga/12 text-bk-la-liga inline-flex h-9 w-9 items-center justify-center rounded-lg">
              <FlameIcon className="h-4.5 w-4.5" />
            </div>
            <h2 className="font-display text-bk-text mt-4 text-xl font-bold uppercase">
              Live League
            </h2>
            <p className="text-bk-text-secondary mt-1 text-xs leading-relaxed">
              Projected rankings updated against the real table all season long.
            </p>
          </div>
          <span className="font-display text-bk-text-secondary group-hover:text-bk-text mt-4 inline-flex items-center gap-1 text-xs font-bold tracking-wider uppercase">
            Open standings
            <ArrowRightIcon className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" />
          </span>
        </Link>

        <Link
          href={`/leagues/${league.slug}/leaderboard`}
          className="group bk-panel hover:bg-bk-surface-raised hover:border-bk-border-strong flex flex-col justify-between p-5 transition-all hover:-translate-y-0.5"
        >
          <div>
            <div className="bg-bk-champion/12 text-bk-champion inline-flex h-9 w-9 items-center justify-center rounded-lg">
              <TrophyIcon className="h-4.5 w-4.5" />
            </div>
            <h2 className="font-display text-bk-text mt-4 text-xl font-bold uppercase">
              Leaderboard
            </h2>
            <p className="text-bk-text-secondary mt-1 text-xs leading-relaxed">
              Finalized season scores, exact bonuses, medals, and recaps.
            </p>
          </div>
          <span className="font-display text-bk-text-secondary group-hover:text-bk-text mt-4 inline-flex items-center gap-1 text-xs font-bold tracking-wider uppercase">
            View ranks
            <ArrowRightIcon className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" />
          </span>
        </Link>

        <Link
          href={`/leagues/${league.slug}/matches`}
          className="group bk-panel hover:bg-bk-surface-raised hover:border-bk-border-strong flex flex-col justify-between p-5 transition-all hover:-translate-y-0.5"
        >
          <div>
            <div className="bg-bk-serie-a/12 text-bk-serie-a inline-flex h-9 w-9 items-center justify-center rounded-lg">
              <StarIcon className="h-4.5 w-4.5" />
            </div>
            <h2 className="font-display text-bk-text mt-4 text-xl font-bold uppercase">
              Match Ratings
            </h2>
            <p className="text-bk-text-secondary mt-1 text-xs leading-relaxed">
              Score starters, subs, and managers 1–10 after the final whistle.
            </p>
          </div>
          <span className="font-display text-bk-text-secondary group-hover:text-bk-text mt-4 inline-flex items-center gap-1 text-xs font-bold tracking-wider uppercase">
            Rate matches
            <ArrowRightIcon className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" />
          </span>
        </Link>
      </section>

      {/* Bottom Data Split: Clubs & Recent Results */}
      {(recentMatches.length > 0 || (season && season.seasonTeams.length > 0)) && (
        <div className="mt-8 grid gap-6 lg:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)]">
          {/* Recent Finished Matches */}
          {recentMatches.length > 0 && (
            <section>
              <div className="mb-3 flex items-center justify-between">
                <h2 className="font-display text-bk-text text-lg font-bold tracking-wide uppercase">
                  Latest Results
                </h2>
                <Link
                  href={`/leagues/${league.slug}/matches`}
                  className={`font-display text-xs font-semibold tracking-wider uppercase hover:underline ${accent.text}`}
                >
                  All matches →
                </Link>
              </div>
              <ul className="bk-panel divide-bk-border divide-y overflow-hidden">
                {recentMatches.map((match) => {
                  const open = getRatingWindow(match) === "open";
                  return (
                    <li key={match.id}>
                      <Link
                        href={`/matches/${match.id}`}
                        className="hover:bg-bk-surface-raised flex items-center gap-3 px-4 py-3 transition-colors"
                      >
                        <div className="text-bk-text-muted hidden w-12 shrink-0 text-[11px] sm:block">
                          {match.matchday
                            ? `MD${match.matchday}`
                            : match.kickoffAt.toISOString().slice(5, 10)}
                        </div>
                        <div className="grid min-w-0 flex-1 grid-cols-[1fr_auto_1fr] items-center gap-2.5 text-sm">
                          <span className="flex min-w-0 items-center justify-end gap-2">
                            <span className="truncate text-right font-medium">
                              {match.homeTeam.shortName ?? match.homeTeam.name}
                            </span>
                            {match.homeTeam.crestUrl && (
                              // eslint-disable-next-line @next/next/no-img-element -- external club crest
                              <img
                                src={match.homeTeam.crestUrl}
                                alt=""
                                width={20}
                                height={20}
                                className="h-5 w-5 shrink-0 object-contain"
                              />
                            )}
                          </span>
                          <span className="bg-bk-surface-elevated border-bk-border font-display min-w-[52px] rounded-md border px-2 py-0.5 text-center text-sm font-bold tabular-nums">
                            {match.homeScore ?? "-"}–{match.awayScore ?? "-"}
                          </span>
                          <span className="flex min-w-0 items-center gap-2">
                            {match.awayTeam.crestUrl && (
                              // eslint-disable-next-line @next/next/no-img-element -- external club crest
                              <img
                                src={match.awayTeam.crestUrl}
                                alt=""
                                width={20}
                                height={20}
                                className="h-5 w-5 shrink-0 object-contain"
                              />
                            )}
                            <span className="truncate font-medium">
                              {match.awayTeam.shortName ?? match.awayTeam.name}
                            </span>
                          </span>
                        </div>
                        <span
                          className={`font-display shrink-0 rounded-md px-2 py-0.5 text-[11px] font-bold tracking-wide uppercase ${
                            open
                              ? `${accent.softBg} ${accent.text}`
                              : "bg-bk-surface-raised text-bk-text-muted"
                          }`}
                        >
                          {open ? "Rate" : `${match._count.ratings}`}
                        </span>
                      </Link>
                    </li>
                  );
                })}
              </ul>
            </section>
          )}

          {/* Participating Clubs Crest Wall */}
          {season && season.seasonTeams.length > 0 && (
            <section className={recentMatches.length === 0 ? "lg:col-span-2" : ""}>
              <div className="mb-3 flex items-center justify-between">
                <h2 className="font-display text-bk-text text-lg font-bold tracking-wide uppercase">
                  {formatSeasonYear(season.year)} Clubs
                </h2>
                <span className="text-bk-text-muted text-xs tabular-nums">
                  {season.seasonTeams.length} teams
                </span>
              </div>
              <div className="bk-panel p-3.5">
                <div
                  className={`grid gap-2 ${
                    recentMatches.length === 0
                      ? "grid-cols-2 sm:grid-cols-4 lg:grid-cols-5"
                      : "grid-cols-2 sm:grid-cols-3 lg:grid-cols-2 xl:grid-cols-3"
                  }`}
                >
                  {season.seasonTeams.map(({ team }) => (
                    <div
                      key={team.id}
                      className="bg-bk-surface-raised border-bk-border flex items-center gap-2 rounded-lg border px-2.5 py-2"
                    >
                      {team.crestUrl ? (
                        // eslint-disable-next-line @next/next/no-img-element -- external club crest
                        <img
                          src={team.crestUrl}
                          alt=""
                          width={20}
                          height={20}
                          className="h-5 w-5 shrink-0 object-contain"
                        />
                      ) : (
                        <span className="bg-bk-surface-elevated h-5 w-5 shrink-0 rounded-full" />
                      )}
                      <span className="truncate text-xs font-medium">
                        {team.shortName ?? team.name}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            </section>
          )}
        </div>
      )}
    </main>
  );
}
