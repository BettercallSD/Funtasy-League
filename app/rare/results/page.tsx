import Link from "next/link";
import { requireUser } from "@/lib/require-user";
import { prisma } from "@/lib/prisma";
import { getDisplayName } from "@/lib/display-name";
import { ensureScored, isValidDay, shiftDay, utcDay } from "@/lib/rare/daily";
import { MIN_PICKS_TO_SCORE, TIER_EMOJI, TIER_LABELS, pickKey } from "@/lib/rare/scoring";
import { getTrivia } from "@/lib/rare/trivia";
import { puzzleNumber } from "@/lib/rare/scoring";
import { SparklesIcon } from "@/components/icons";

export default async function RareResultsPage({
  searchParams,
}: {
  searchParams: Promise<{ date?: string }>;
}) {
  const { date: dateParam } = await searchParams;
  const today = utcDay();
  const date = dateParam && isValidDay(dateParam) ? dateParam : shiftDay(today, -1);
  const session = await requireUser(`/rare/results?date=${date}`);

  const nav = (
    <div className="mt-3 flex flex-wrap items-center gap-2 text-xs font-medium">
      <Link
        href={`/rare/results?date=${shiftDay(date, -1)}`}
        className="border-bk-border bg-bk-surface hover:bg-bk-surface-raised rounded-lg border px-3 py-1.5 transition-colors"
      >
        ← Previous day
      </Link>
      {date < shiftDay(today, -1) && (
        <Link
          href={`/rare/results?date=${shiftDay(date, 1)}`}
          className="border-bk-border bg-bk-surface hover:bg-bk-surface-raised rounded-lg border px-3 py-1.5 transition-colors"
        >
          Next day →
        </Link>
      )}
      <Link
        href="/rare"
        className="border-bk-champion/40 bg-bk-champion/12 text-bk-champion hover:bg-bk-champion/20 rounded-lg border px-3 py-1.5 transition-colors"
      >
        Today&apos;s prompts
      </Link>
    </div>
  );

  if (date >= today) {
    return (
      <main className="mx-auto w-full max-w-2xl flex-1 px-4 py-6 sm:py-10">
        <div className="border-bk-champion border-l-4 pl-4">
          <p className="font-display text-bk-champion flex items-center gap-1.5 text-xs font-bold tracking-widest uppercase">
            <SparklesIcon className="h-3.5 w-3.5" />
            Worldie
          </p>
          <h1 className="font-display mt-0.5 text-3xl font-bold uppercase">Results</h1>
        </div>
        {nav}
        <div className="bk-panel mt-6 p-8 text-center">
          <p className="text-bk-text-secondary text-sm">
            Today&apos;s rarity is revealed once the day ends (midnight UTC) — come back tomorrow.
          </p>
        </div>
      </main>
    );
  }

  await ensureScored(date);

  const prompts = await prisma.rarePrompt.findMany({
    where: { date },
    orderBy: { slot: "asc" },
    include: { picks: true },
  });

  const playerIds = new Set<string>();
  const teamIds = new Set<string>();
  const userIds = new Set<string>();
  for (const prompt of prompts) {
    for (const pick of prompt.picks) {
      if (pick.playerId) playerIds.add(pick.playerId);
      if (pick.teamId) teamIds.add(pick.teamId);
      userIds.add(pick.userId);
    }
  }
  const [players, teams, users] = await Promise.all([
    prisma.player.findMany({
      where: { id: { in: [...playerIds] } },
      include: { currentTeam: true },
    }),
    prisma.team.findMany({ where: { id: { in: [...teamIds] } } }),
    prisma.user.findMany({ where: { id: { in: [...userIds] } } }),
  ]);
  const nameOf = new Map<string, string>([
    ...players.map((player) => [`p:${player.id}`, player.name] as const),
    ...teams.map((team) => [`t:${team.id}`, team.name] as const),
  ]);
  for (const prompt of prompts) {
    if (prompt.kind !== "TRIVIA") continue;
    for (const answer of getTrivia(prompt.filter)?.answers ?? []) {
      nameOf.set(`a:${answer.id}`, answer.name);
    }
  }
  const userById = new Map(users.map((user) => [user.id, user]));

  const totals = new Map<string, number>();
  for (const prompt of prompts) {
    for (const pick of prompt.picks) {
      totals.set(pick.userId, (totals.get(pick.userId) ?? 0) + (pick.points ?? 0));
    }
  }
  const leaderboard = [...totals.entries()].sort((a, b) => b[1] - a[1]).slice(0, 10);
  const myTotal = totals.get(session.user.id);

  return (
    <main className="mx-auto w-full max-w-3xl flex-1 px-4 py-6 sm:py-10">
      <div className="border-bk-champion border-l-4 pl-4">
        <p className="font-display text-bk-champion flex items-center gap-1.5 text-xs font-bold tracking-widest uppercase">
          <SparklesIcon className="h-3.5 w-3.5" />#{puzzleNumber(date)} · {date}
        </p>
        <h1 className="font-display mt-0.5 text-3xl font-bold uppercase sm:text-4xl">
          Worldie Results
        </h1>
      </div>
      {nav}

      {prompts.length === 0 ? (
        <div className="bk-panel mt-6 p-8 text-center">
          <p className="text-bk-text-secondary text-sm">No prompts were played that day.</p>
        </div>
      ) : (
        <>
          {myTotal !== undefined && (
            <div className="border-bk-champion/35 bg-bk-champion/[0.08] mt-6 flex items-center justify-between rounded-xl border px-5 py-4">
              <span className="text-bk-text-secondary text-sm font-medium">Your day total</span>
              <span className="font-display text-bk-champion text-3xl font-bold tabular-nums">
                {myTotal} pts
              </span>
            </div>
          )}

          <div className="mt-6 space-y-3">
            {prompts.map((prompt) => {
              const counts = new Map<string, number>();
              const answered = prompt.picks.filter((pick) => pickKey(pick) !== null);
              for (const pick of answered) {
                const key = pickKey(pick) as string;
                counts.set(key, (counts.get(key) ?? 0) + 1);
              }
              const top = [...counts.entries()].sort((a, b) => b[1] - a[1]).slice(0, 3);
              const mine = prompt.picks.find((pick) => pick.userId === session.user.id);
              const mineKey = mine ? pickKey(mine) : null;
              const timedOut = mine !== undefined && mineKey === null;

              return (
                <div key={prompt.id} className="bk-panel p-4">
                  <div className="flex items-start justify-between gap-2">
                    <h3 className="font-display text-lg leading-snug font-bold">{prompt.text}</h3>
                    <span className="bg-bk-surface-elevated text-bk-text-muted shrink-0 rounded-md px-2 py-0.5 text-[10px] font-semibold tracking-wider uppercase tabular-nums">
                      {answered.length} ans
                    </span>
                  </div>

                  {mine && mineKey ? (
                    <div className="bg-bk-surface-raised border-bk-border mt-2.5 flex flex-wrap items-center justify-between gap-2 rounded-lg border px-3 py-2 text-sm">
                      <span>
                        <span className="text-bk-text-muted mr-1.5 text-xs">You:</span>
                        <span className="font-semibold">{nameOf.get(mineKey)}</span>
                      </span>
                      {mine.tier ? (
                        <span className="font-display text-bk-champion text-xs font-bold tracking-wide uppercase">
                          {TIER_EMOJI[mine.tier]} {TIER_LABELS[mine.tier]} (+{mine.points}) ·{" "}
                          {counts.get(mineKey)} picked
                        </span>
                      ) : (
                        <span className="text-bk-text-muted text-xs">
                          Needs {MIN_PICKS_TO_SCORE}+ answers to score
                        </span>
                      )}
                    </div>
                  ) : timedOut ? (
                    <p className="text-bk-bundesliga mt-2 text-xs font-medium">
                      Sitter missed — no answer.
                    </p>
                  ) : (
                    <p className="text-bk-text-muted mt-2 text-xs">
                      You didn&apos;t answer this one.
                    </p>
                  )}

                  {top.length > 0 && (
                    <p className="text-bk-text-muted mt-2.5 text-xs">
                      Most common:{" "}
                      <span className="text-bk-text-secondary">
                        {top
                          .map(([key, count]) => `${nameOf.get(key) ?? "?"} (${count})`)
                          .join(", ")}
                      </span>
                    </p>
                  )}
                </div>
              );
            })}
          </div>

          {leaderboard.length > 0 && (
            <section className="mt-8">
              <h2 className="font-display text-xl font-bold tracking-wide uppercase">
                Day Leaderboard
              </h2>
              <div className="bk-panel mt-3 overflow-hidden">
                <table className="w-full border-collapse text-sm">
                  <thead>
                    <tr className="bg-bk-surface-raised border-bk-border text-bk-text-muted border-b text-left text-[11px] font-semibold tracking-wider uppercase">
                      <th className="w-14 px-4 py-2.5">Rank</th>
                      <th className="px-4 py-2.5">Player</th>
                      <th className="px-4 py-2.5 text-right">Points</th>
                    </tr>
                  </thead>
                  <tbody className="divide-bk-border divide-y">
                    {leaderboard.map(([userId, points], index) => {
                      const user = userById.get(userId);
                      const isMe = userId === session.user.id;
                      return (
                        <tr
                          key={userId}
                          className={
                            isMe
                              ? "bg-bk-champion/10"
                              : "bg-bk-surface hover:bg-bk-surface-raised transition-colors"
                          }
                        >
                          <td className="font-display px-4 py-3 text-base font-bold tabular-nums">
                            {index + 1}
                          </td>
                          <td className="px-4 py-3 font-medium">
                            {user ? getDisplayName(user) : "Anonymous"}
                          </td>
                          <td className="font-display px-4 py-3 text-right text-lg font-bold tabular-nums">
                            {points}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </section>
          )}
        </>
      )}
    </main>
  );
}
