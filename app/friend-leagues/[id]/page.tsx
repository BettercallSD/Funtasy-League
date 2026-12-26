import Link from "next/link";
import { notFound } from "next/navigation";
import { headers } from "next/headers";
import { requireUser } from "@/lib/require-user";
import { prisma } from "@/lib/prisma";
import { formatSeasonYear } from "@/lib/format-season";
import { getFriendLeagueScores } from "@/lib/friend-league-leaderboard";
import { computeRanks } from "@/lib/rank-predictions";
import { getMedalEmoji } from "@/lib/medals";
import { getDisplayName } from "@/lib/display-name";
import { removeMember } from "@/lib/actions/friend-league-actions";
import { CopyButton } from "@/components/copy-button";
import { ArrowLeftIcon, TrophyIcon } from "@/components/icons";

export default async function FriendLeagueDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const session = await requireUser(`/friend-leagues/${id}`);

  const friendLeague = await prisma.friendLeague.findUnique({
    where: { id },
    include: {
      seasons: { include: { season: { include: { league: true } } } },
      members: { include: { user: true } },
    },
  });
  if (!friendLeague) notFound();

  const isMember = friendLeague.members.some((member) => member.userId === session.user.id);
  if (!isMember) notFound();

  const isCreator = friendLeague.creatorId === session.user.id;

  const headerList = await headers();
  const host = headerList.get("host");
  const protocol = process.env.NODE_ENV === "production" ? "https" : "http";
  const inviteUrl = `${protocol}://${host}/join/${friendLeague.inviteCode}`;

  const scores = await getFriendLeagueScores(friendLeague.id);
  const ranked = computeRanks(
    scores.map((memberScore) => ({
      ...memberScore,
      score: memberScore.totalScore,
      exactBonusCount: memberScore.totalExactBonusCount,
    })),
  );

  return (
    <main className="mx-auto w-full max-w-4xl flex-1 px-4 py-6 sm:py-10">
      <Link
        href="/friend-leagues"
        className="text-bk-text-secondary hover:text-bk-text mb-4 inline-flex items-center gap-1.5 text-xs font-medium transition-colors"
      >
        <ArrowLeftIcon className="h-3.5 w-3.5" />
        All Friend Leagues
      </Link>

      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="border-bk-text border-l-4 pl-4">
          <p className="font-display text-bk-text-secondary text-xs font-bold tracking-widest uppercase">
            Friend League · {friendLeague.members.length} members
          </p>
          <h1 className="font-display mt-0.5 text-3xl font-bold uppercase sm:text-4xl">
            {friendLeague.name}
          </h1>
        </div>
        <Link
          href={`/friend-leagues/${friendLeague.id}/recap`}
          className="font-display border-bk-champion/40 bg-bk-champion/12 text-bk-champion hover:bg-bk-champion/20 inline-flex items-center gap-1.5 rounded-xl border px-4 py-2 text-xs font-bold tracking-wider uppercase transition-colors"
        >
          <TrophyIcon className="h-3.5 w-3.5" />
          My recap
        </Link>
      </div>

      {/* Season scope pills */}
      <div className="mt-4 flex flex-wrap gap-1.5">
        {friendLeague.seasons.map(({ season }) => (
          <span
            key={season.id}
            className="bg-bk-surface-raised border-bk-border text-bk-text-secondary rounded-lg border px-2.5 py-1 text-xs font-medium"
          >
            {season.league.name} · {formatSeasonYear(season.year)}
          </span>
        ))}
      </div>

      {isCreator && (
        <div className="bk-panel mt-5 flex flex-wrap items-center justify-between gap-3 p-4">
          <div className="min-w-0 flex-1">
            <p className="font-display text-bk-text-muted text-[11px] font-bold tracking-widest uppercase">
              Invite link · Code:{" "}
              <span className="text-bk-text font-mono tracking-normal">
                {friendLeague.inviteCode}
              </span>
            </p>
            <p className="text-bk-text-secondary mt-1 truncate font-mono text-xs">{inviteUrl}</p>
          </div>
          <CopyButton text={inviteUrl} label="Copy link" />
        </div>
      )}

      <div className="mt-6 grid gap-6 lg:grid-cols-[minmax(0,1.4fr)_minmax(0,0.8fr)]">
        <section>
          <h2 className="font-display mb-3 text-lg font-bold tracking-wide uppercase">Standings</h2>
          <div className="bk-panel overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full min-w-[360px] border-collapse text-sm">
                <thead>
                  <tr className="bg-bk-surface-raised border-bk-border text-bk-text-muted border-b text-left text-[11px] font-semibold tracking-wider uppercase">
                    <th className="w-14 px-4 py-2.5">Rank</th>
                    <th className="px-4 py-2.5">Member</th>
                    <th className="px-4 py-2.5 text-right">Score</th>
                  </tr>
                </thead>
                <tbody className="divide-bk-border divide-y">
                  {ranked.map((entry) => {
                    const isMe = entry.userId === session.user.id;
                    return (
                      <tr
                        key={entry.userId}
                        className={
                          isMe
                            ? "bg-bk-serie-a/10"
                            : "bg-bk-surface hover:bg-bk-surface-raised transition-colors"
                        }
                      >
                        <td className="font-display px-4 py-3 text-base font-bold tabular-nums">
                          {getMedalEmoji(entry.rank) ?? entry.rank}
                        </td>
                        <td className="px-4 py-3 font-medium">
                          <span className="flex items-center gap-2">
                            <span className="truncate">{entry.userName}</span>
                            {isMe && (
                              <span className="font-display bg-bk-serie-a/15 text-bk-serie-a rounded px-1.5 py-0.5 text-[10px] font-bold tracking-wider uppercase">
                                You
                              </span>
                            )}
                          </span>
                        </td>
                        <td className="font-display px-4 py-3 text-right text-lg font-bold tabular-nums">
                          {entry.totalScore}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </section>

        <section>
          <h2 className="font-display mb-3 text-lg font-bold tracking-wide uppercase">
            Members ({friendLeague.members.length})
          </h2>
          <ul className="bk-panel divide-bk-border divide-y overflow-hidden">
            {friendLeague.members.map((member) => (
              <li
                key={member.id}
                className="bg-bk-surface flex items-center justify-between gap-2 px-3.5 py-3 text-sm"
              >
                <span className="flex min-w-0 items-center gap-2">
                  <span className="truncate font-medium">{getDisplayName(member.user)}</span>
                  {member.userId === friendLeague.creatorId && (
                    <span className="bg-bk-champion/15 text-bk-champion font-display shrink-0 rounded px-1.5 py-0.5 text-[10px] font-bold tracking-wider uppercase">
                      Host
                    </span>
                  )}
                </span>
                {isCreator && member.userId !== friendLeague.creatorId && (
                  <form action={removeMember.bind(null, friendLeague.id, member.userId)}>
                    <button
                      type="submit"
                      className="text-bk-bundesliga hover:bg-bk-bundesliga/10 cursor-pointer rounded px-2 py-1 text-xs font-semibold transition-colors"
                    >
                      Remove
                    </button>
                  </form>
                )}
              </li>
            ))}
          </ul>
        </section>
      </div>
    </main>
  );
}
