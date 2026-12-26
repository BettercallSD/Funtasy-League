import Link from "next/link";
import { notFound } from "next/navigation";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { LEAGUE_ACCENT_CLASSES, getLeague } from "@/lib/leagues";
import { formatSeasonYear } from "@/lib/format-season";
import {
  MIN_VOTES_TO_SHOW,
  getRatingWindow,
  ratingClosesAt,
  summarizeRatings,
} from "@/lib/match-ratings";
import { MatchRatingForm, type RatePerson, type RateTeam } from "@/components/match-rating-form";
import { ArrowLeftIcon, ClockIcon, TrophyIcon } from "@/components/icons";

const POSITION_ORDER = [
  "goalkeeper",
  "defence",
  "back",
  "midfield",
  "offence",
  "forward",
  "winger",
];
function positionRank(position: string | null): number {
  const value = (position ?? "").toLowerCase();
  const index = POSITION_ORDER.findIndex((word) => value.includes(word));
  return index === -1 ? POSITION_ORDER.length : index;
}

function ratingBadgeClass(score: number): string {
  if (score >= 8.5) return "bg-sky-500/20 text-sky-300 border-sky-400/40";
  if (score >= 7) return "bg-bk-serie-a/20 text-bk-serie-a border-bk-serie-a/40";
  if (score >= 5.5) return "bg-amber-500/20 text-amber-300 border-amber-400/40";
  return "bg-bk-bundesliga/20 text-bk-bundesliga border-bk-bundesliga/40";
}

export default async function MatchPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const session = await auth();

  const match = await prisma.match.findUnique({
    where: { id },
    include: {
      season: { include: { league: true } },
      homeTeam: { include: { coach: true, players: true } },
      awayTeam: { include: { coach: true, players: true } },
    },
  });
  if (!match) notFound();

  const leagueConfig = getLeague(match.season.league.slug);
  const accent = leagueConfig ? LEAGUE_ACCENT_CLASSES[leagueConfig.slug] : null;
  const window = getRatingWindow(match);

  const ratingRows = await prisma.matchRating.findMany({
    where: { matchId: match.id },
    select: { userId: true, playerId: true, coachId: true, role: true, score: true },
  });
  const summaries = summarizeRatings(ratingRows);
  const myRows = session?.user?.id
    ? ratingRows.filter((row) => row.userId === session.user.id)
    : [];

  const sides = [match.homeTeam, match.awayTeam];

  function personFor(
    key: string,
    name: string,
    detail: string | null,
    isManager: boolean,
  ): RatePerson {
    const summary = summaries.get(key);
    const show = summary && summary.votes >= MIN_VOTES_TO_SHOW;
    return {
      key,
      name,
      detail,
      isManager,
      communityAverage: show ? summary.average : null,
      communityVotes: show ? summary.votes : 0,
    };
  }

  const teams: RateTeam[] = sides.map((team) => ({
    teamId: team.id,
    name: team.name,
    crestUrl: team.crestUrl,
    people: [
      ...(team.coach ? [personFor(`c:${team.coach.id}`, team.coach.name, null, true)] : []),
      ...[...team.players]
        .sort(
          (a, b) =>
            positionRank(a.position) - positionRank(b.position) || a.name.localeCompare(b.name),
        )
        .map((player) => personFor(`p:${player.id}`, player.name, player.position, false)),
    ],
  }));

  const initial: Record<string, { role: "STARTER" | "SUBSTITUTE" | "MANAGER"; score: number }> = {};
  for (const row of myRows) {
    initial[row.playerId ? `p:${row.playerId}` : `c:${row.coachId}`] = {
      role: row.role,
      score: row.score,
    };
  }

  const nameByKey = new Map<string, { name: string; team: string }>();
  for (const team of sides) {
    if (team.coach) nameByKey.set(`c:${team.coach.id}`, { name: team.coach.name, team: team.name });
    for (const player of team.players)
      nameByKey.set(`p:${player.id}`, { name: player.name, team: team.name });
  }
  const leaderboard = [...summaries.values()]
    .filter((summary) => summary.votes >= MIN_VOTES_TO_SHOW && nameByKey.has(summary.key))
    .sort((a, b) => b.average - a.average || b.votes - a.votes);
  const motm = leaderboard.find((summary) => summary.role !== "MANAGER");

  const callbackUrl = `/matches/${match.id}`;

  return (
    <main className="mx-auto w-full max-w-5xl flex-1 px-4 py-6 sm:py-8">
      <Link
        href={`/leagues/${match.season.league.slug}/matches`}
        className="text-bk-text-secondary hover:text-bk-text mb-4 inline-flex items-center gap-1.5 text-xs font-medium transition-colors"
      >
        <ArrowLeftIcon className="h-3.5 w-3.5" />
        Back to {match.season.league.name} matches
      </Link>

      {/* Broadcast Scoreboard Header */}
      <section className="bk-panel relative overflow-hidden p-6 sm:p-8">
        {accent && (
          <div
            className={`pointer-events-none absolute inset-0 bg-gradient-to-br ${accent.heroGlow}`}
          />
        )}
        <div className="bk-pitch-grid pointer-events-none absolute inset-0 opacity-50" />

        <div className="relative">
          <p
            className={`font-display text-center text-xs font-bold tracking-widest uppercase ${accent?.text ?? "text-bk-text-secondary"}`}
          >
            {match.season.league.name} · {formatSeasonYear(match.season.year)}
            {match.matchday ? ` · Matchday ${match.matchday}` : ""}
          </p>

          <div className="mt-5 grid grid-cols-[1fr_auto_1fr] items-center gap-4 sm:gap-8">
            <div className="flex flex-col items-center gap-2.5 text-center">
              {match.homeTeam.crestUrl ? (
                // eslint-disable-next-line @next/next/no-img-element -- external club crest
                <img
                  src={match.homeTeam.crestUrl}
                  alt={match.homeTeam.name}
                  className="h-14 w-14 object-contain sm:h-18 sm:w-18"
                />
              ) : (
                <span className="bg-bk-surface-elevated h-14 w-14 rounded-full sm:h-18 sm:w-18" />
              )}
              <span className="font-display text-base leading-tight font-bold uppercase sm:text-xl">
                {match.homeTeam.name}
              </span>
            </div>

            <div className="text-center">
              <div className="bg-bk-surface-elevated/90 border-bk-border-strong font-display rounded-xl border px-4 py-2 text-4xl font-bold tracking-tight tabular-nums shadow-lg sm:px-6 sm:py-3 sm:text-5xl">
                {match.status === "FINISHED"
                  ? `${match.homeScore ?? "-"} : ${match.awayScore ?? "-"}`
                  : "VS"}
              </div>
              <p className="text-bk-text-muted mt-2 text-[11px] font-medium tracking-wider uppercase">
                {match.status === "FINISHED" ? "Full Time" : "Scheduled"} ·{" "}
                {match.kickoffAt.toUTCString().slice(5, 22)} UTC
              </p>
            </div>

            <div className="flex flex-col items-center gap-2.5 text-center">
              {match.awayTeam.crestUrl ? (
                // eslint-disable-next-line @next/next/no-img-element -- external club crest
                <img
                  src={match.awayTeam.crestUrl}
                  alt={match.awayTeam.name}
                  className="h-14 w-14 object-contain sm:h-18 sm:w-18"
                />
              ) : (
                <span className="bg-bk-surface-elevated h-14 w-14 rounded-full sm:h-18 sm:w-18" />
              )}
              <span className="font-display text-base leading-tight font-bold uppercase sm:text-xl">
                {match.awayTeam.name}
              </span>
            </div>
          </div>
        </div>
      </section>

      {motm && nameByKey.get(motm.key) && (
        <div className="border-bk-champion/35 bg-bk-champion/[0.08] mt-5 flex flex-wrap items-center justify-between gap-3 rounded-xl border px-4 py-3">
          <div className="flex items-center gap-3">
            <div className="bg-bk-champion/15 text-bk-champion flex h-9 w-9 shrink-0 items-center justify-center rounded-lg">
              <TrophyIcon className="h-4.5 w-4.5" />
            </div>
            <div>
              <p className="text-bk-champion font-display text-[11px] font-bold tracking-widest uppercase">
                Fans&apos; Man of the Match
              </p>
              <p className="text-sm font-semibold">
                {nameByKey.get(motm.key)?.name}{" "}
                <span className="text-bk-text-secondary font-normal">
                  · {nameByKey.get(motm.key)?.team}
                </span>
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <span className="text-bk-text-muted text-xs">{motm.votes} votes</span>
            <span
              className={`font-display rounded-lg border px-2.5 py-1 text-lg font-bold tabular-nums ${ratingBadgeClass(motm.average)}`}
            >
              {motm.average}
            </span>
          </div>
        </div>
      )}

      {window === "not-finished" && (
        <div className="bk-panel text-bk-text-secondary mt-5 p-6 text-center text-sm">
          Ratings open once this match finishes — come back after the final whistle.
        </div>
      )}
      {window === "closed" && (
        <div className="bk-panel text-bk-text-secondary mt-5 p-6 text-center text-sm">
          The rating window for this match has closed.
        </div>
      )}

      {window === "open" && (
        <div className="bk-panel text-bk-text-secondary mt-5 flex flex-wrap items-center justify-between gap-3 px-4 py-3 text-xs">
          <span className="flex items-center gap-2">
            <ClockIcon className="text-bk-text-muted h-4 w-4 shrink-0" />
            Open until{" "}
            <span className="text-bk-text font-medium">
              {ratingClosesAt(match.kickoffAt).toUTCString().slice(0, 22)} UTC
            </span>
            · Fan averages show at {MIN_VOTES_TO_SHOW}+ votes.
          </span>
          {!session?.user && (
            <Link
              href={`/signin?callbackUrl=${encodeURIComponent(callbackUrl)}`}
              className="font-display bg-bk-text text-bk-bg rounded-lg px-4 py-1.5 text-xs font-bold tracking-wide uppercase"
            >
              Sign in to rate
            </Link>
          )}
        </div>
      )}

      {window === "open" && session?.user && (
        <div className="mt-5">
          <MatchRatingForm matchId={match.id} teams={teams} initial={initial} />
        </div>
      )}

      {leaderboard.length > 0 && (
        <section className="mt-8">
          <h2 className="font-display text-xl font-bold tracking-wide uppercase">Fan Ratings</h2>
          <div className="bk-panel mt-3 overflow-hidden">
            <table className="w-full border-collapse text-sm">
              <thead>
                <tr className="bg-bk-surface-raised border-bk-border text-bk-text-muted border-b text-left text-[11px] font-semibold tracking-wider uppercase">
                  <th className="px-4 py-2.5">Name</th>
                  <th className="px-4 py-2.5">Role</th>
                  <th className="px-4 py-2.5 text-right">Votes</th>
                  <th className="px-4 py-2.5 text-right">Rating</th>
                </tr>
              </thead>
              <tbody className="divide-bk-border divide-y">
                {leaderboard.map((summary) => (
                  <tr
                    key={summary.key}
                    className="bg-bk-surface hover:bg-bk-surface-raised transition-colors"
                  >
                    <td className="px-4 py-2.5">
                      <span className="font-medium">{nameByKey.get(summary.key)?.name}</span>{" "}
                      <span className="text-bk-text-muted text-xs">
                        {nameByKey.get(summary.key)?.team}
                      </span>
                    </td>
                    <td className="text-bk-text-secondary px-4 py-2.5 text-xs">
                      {summary.role === "STARTER"
                        ? "Started"
                        : summary.role === "SUBSTITUTE"
                          ? "Sub"
                          : "Manager"}
                    </td>
                    <td className="text-bk-text-secondary px-4 py-2.5 text-right tabular-nums">
                      {summary.votes}
                    </td>
                    <td className="px-4 py-2.5 text-right">
                      <span
                        className={`font-display inline-flex min-w-[44px] items-center justify-center rounded-md border px-2 py-0.5 text-sm font-bold tabular-nums ${ratingBadgeClass(summary.average)}`}
                      >
                        {summary.average}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </main>
  );
}
