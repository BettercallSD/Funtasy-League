import Link from "next/link";
import { notFound } from "next/navigation";
import { requireUser } from "@/lib/require-user";
import { prisma } from "@/lib/prisma";
import { formatSeasonYear } from "@/lib/format-season";
import { joinFriendLeague } from "@/lib/actions/friend-league-actions";
import { ArrowRightIcon, UsersIcon } from "@/components/icons";

export default async function JoinFriendLeaguePage({
  params,
}: {
  params: Promise<{ code: string }>;
}) {
  const { code } = await params;
  const session = await requireUser(`/join/${code}`);

  const friendLeague = await prisma.friendLeague.findUnique({
    where: { inviteCode: code },
    include: {
      seasons: { include: { season: { include: { league: true } } } },
      _count: { select: { members: true } },
      members: { where: { userId: session.user.id } },
    },
  });
  if (!friendLeague) notFound();

  const isAlreadyMember = friendLeague.members.length > 0;
  const action = joinFriendLeague.bind(null, code);

  return (
    <main className="mx-auto flex w-full max-w-md flex-1 flex-col items-center justify-center px-4 py-12">
      <div className="bk-panel w-full p-7 text-center shadow-2xl shadow-black/50">
        <div className="bg-bk-surface-elevated border-bk-border text-bk-serie-a mx-auto flex h-12 w-12 items-center justify-center rounded-2xl border">
          <UsersIcon className="h-6 w-6" />
        </div>
        <p className="font-display text-bk-text-muted mt-4 text-[11px] font-bold tracking-widest uppercase">
          League Invite
        </p>
        <h1 className="font-display text-bk-text mt-1 text-3xl font-bold uppercase">
          {friendLeague.name}
        </h1>
        <p className="text-bk-text-muted mt-1 text-xs tabular-nums">
          {friendLeague._count.members} member
          {friendLeague._count.members === 1 ? "" : "s"} already in
        </p>

        <div className="mt-4 flex flex-wrap justify-center gap-1.5">
          {friendLeague.seasons.map(({ season }) => (
            <span
              key={season.id}
              className="bg-bk-surface-raised border-bk-border text-bk-text-secondary rounded-lg border px-2.5 py-1 text-xs"
            >
              {season.league.name} · {formatSeasonYear(season.year)}
            </span>
          ))}
        </div>

        {isAlreadyMember ? (
          <div className="mt-6">
            <p className="text-bk-text-secondary text-sm">You&apos;re already in this league.</p>
            <Link
              href={`/friend-leagues/${friendLeague.id}`}
              className="font-display bg-bk-text text-bk-bg mt-4 inline-flex w-full items-center justify-center gap-1.5 rounded-xl px-5 py-3 text-sm font-bold tracking-wide uppercase"
            >
              Go to league
              <ArrowRightIcon className="h-4 w-4" />
            </Link>
          </div>
        ) : (
          <form action={action} className="mt-6">
            <button
              type="submit"
              className="font-display bg-bk-serie-a w-full cursor-pointer rounded-xl px-5 py-3 text-sm font-bold tracking-wide text-slate-950 uppercase transition-opacity hover:opacity-90"
            >
              Join league
            </button>
          </form>
        )}
      </div>
    </main>
  );
}
