import Link from "next/link";
import { requireUser } from "@/lib/require-user";
import { prisma } from "@/lib/prisma";
import { formatSeasonYear } from "@/lib/format-season";
import { createFriendLeague } from "@/lib/actions/friend-league-actions";
import { ArrowLeftIcon } from "@/components/icons";

export default async function NewFriendLeaguePage() {
  await requireUser("/friend-leagues/new");

  const seasons = await prisma.season.findMany({
    include: { league: true },
    orderBy: [{ league: { name: "asc" } }, { year: "desc" }],
  });

  return (
    <main className="mx-auto w-full max-w-2xl flex-1 px-4 py-6 sm:py-10">
      <Link
        href="/friend-leagues"
        className="text-bk-text-secondary hover:text-bk-text mb-4 inline-flex items-center gap-1.5 text-xs font-medium transition-colors"
      >
        <ArrowLeftIcon className="h-3.5 w-3.5" />
        Back to Friend Leagues
      </Link>

      <div className="border-bk-text border-l-4 pl-4">
        <p className="font-display text-bk-text-secondary text-xs font-bold tracking-widest uppercase">
          New Mini-League
        </p>
        <h1 className="font-display mt-0.5 text-3xl font-bold uppercase">Create a friend league</h1>
      </div>

      <p className="text-bk-text-secondary mt-3 text-sm">
        Pick which season(s) it covers — points are only summed within that scope, so everyone stays
        like-for-like.
      </p>

      <form action={createFriendLeague} className="bk-panel mt-6 space-y-6 p-5 sm:p-6">
        <div>
          <label
            className="font-display text-bk-text-secondary block text-xs font-bold tracking-wider uppercase"
            htmlFor="name"
          >
            League name
          </label>
          <input
            id="name"
            name="name"
            required
            maxLength={60}
            placeholder="e.g. Sunday League Ball Knowers"
            className="bk-input mt-2 w-full px-3.5 py-2.5 text-sm"
          />
        </div>

        <fieldset>
          <legend className="font-display text-bk-text-secondary text-xs font-bold tracking-wider uppercase">
            Included Seasons
          </legend>
          {seasons.length === 0 && (
            <p className="text-bk-text-muted mt-2 text-sm">
              No seasons exist yet — a commissioner needs to set one up first.
            </p>
          )}
          <div className="mt-2.5 grid gap-2 sm:grid-cols-2">
            {seasons.map((season) => (
              <label
                key={season.id}
                className="border-bk-border bg-bk-bg hover:border-bk-border-strong flex cursor-pointer items-center gap-2.5 rounded-lg border px-3 py-2.5 text-sm transition-colors"
              >
                <input
                  type="checkbox"
                  name="seasonIds"
                  value={season.id}
                  className="accent-bk-serie-a h-4 w-4 rounded"
                />
                <span className="truncate font-medium">
                  {season.league.name} · {formatSeasonYear(season.year)}
                </span>
              </label>
            ))}
          </div>
        </fieldset>

        <button
          type="submit"
          className="font-display bg-bk-text text-bk-bg cursor-pointer rounded-xl px-6 py-2.5 text-sm font-bold tracking-wide uppercase transition-opacity hover:opacity-90"
        >
          Create league
        </button>
      </form>
    </main>
  );
}
