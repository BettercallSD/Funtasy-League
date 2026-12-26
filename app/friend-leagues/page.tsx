import Link from "next/link";
import { requireUser } from "@/lib/require-user";
import { prisma } from "@/lib/prisma";
import { JoinByCodeForm } from "@/components/join-by-code-form";
import { ArrowRightIcon, PlusIcon, UsersIcon } from "@/components/icons";

export default async function FriendLeaguesPage() {
  const session = await requireUser("/friend-leagues");

  const memberships = await prisma.friendLeagueMember.findMany({
    where: { userId: session.user.id },
    include: {
      friendLeague: { include: { _count: { select: { members: true, seasons: true } } } },
    },
    orderBy: { joinedAt: "desc" },
  });

  return (
    <main className="mx-auto w-full max-w-3xl flex-1 px-4 py-6 sm:py-10">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="border-bk-text border-l-4 pl-4">
          <p className="font-display text-bk-text-secondary text-xs font-bold tracking-widest uppercase">
            Private Mini-Leagues
          </p>
          <h1 className="font-display mt-0.5 text-3xl font-bold uppercase sm:text-4xl">
            Friend Leagues
          </h1>
        </div>
        <Link
          href="/friend-leagues/new"
          className="font-display bg-bk-text text-bk-bg inline-flex items-center gap-1.5 rounded-xl px-4 py-2.5 text-xs font-bold tracking-wide uppercase transition-opacity hover:opacity-90"
        >
          <PlusIcon className="h-4 w-4" />
          Create league
        </Link>
      </div>

      <div className="mt-6">
        <JoinByCodeForm />
      </div>

      {memberships.length === 0 ? (
        <div className="bk-panel mt-6 p-10 text-center">
          <UsersIcon className="text-bk-text-muted mx-auto h-8 w-8" />
          <p className="font-display mt-3 text-xl font-bold uppercase">No leagues yet</p>
          <p className="text-bk-text-secondary mx-auto mt-1 max-w-sm text-sm">
            Create a private league and send your invite code to the group chat, or enter a code
            above.
          </p>
        </div>
      ) : (
        <ul className="mt-6 grid gap-3 sm:grid-cols-2">
          {memberships.map((membership) => (
            <li key={membership.friendLeague.id}>
              <Link
                href={`/friend-leagues/${membership.friendLeague.id}`}
                className="group bk-panel hover:bg-bk-surface-raised hover:border-bk-border-strong flex items-center justify-between gap-3 p-4 transition-all hover:-translate-y-0.5"
              >
                <div className="min-w-0">
                  <p className="font-display truncate text-lg font-bold">
                    {membership.friendLeague.name}
                  </p>
                  <p className="text-bk-text-muted mt-0.5 text-xs tabular-nums">
                    {membership.friendLeague._count.members} member
                    {membership.friendLeague._count.members === 1 ? "" : "s"} ·{" "}
                    {membership.friendLeague._count.seasons} season
                    {membership.friendLeague._count.seasons === 1 ? "" : "s"}
                  </p>
                </div>
                <ArrowRightIcon className="text-bk-text-muted group-hover:text-bk-text h-4 w-4 shrink-0 transition-transform group-hover:translate-x-0.5" />
              </Link>
            </li>
          ))}
        </ul>
      )}
    </main>
  );
}
