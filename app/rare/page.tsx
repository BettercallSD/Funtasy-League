import { requireUser } from "@/lib/require-user";
import { shiftDay, utcDay } from "@/lib/rare/daily";
import { getMyDay } from "@/lib/rare/my-day";
import { RareGame } from "@/components/rare-game";
import { SparklesIcon } from "@/components/icons";

export default async function RarePage() {
  const session = await requireUser("/rare");
  const today = utcDay();
  const prompts = await getMyDay(session.user.id, today);

  return (
    <main className="mx-auto w-full max-w-xl flex-1 px-4 py-6 sm:py-10">
      <div className="border-bk-champion border-l-4 pl-4">
        <p className="font-display text-bk-champion flex items-center gap-1.5 text-xs font-bold tracking-widest uppercase">
          <SparklesIcon className="h-3.5 w-3.5" />
          Daily Rarity Trivia · {today}
        </p>
        <h1 className="font-display mt-0.5 text-3xl font-bold uppercase sm:text-4xl">Worldie</h1>
        <p className="text-bk-text-secondary mt-1 text-sm">
          One answer per prompt — the fewer players who pick the same one, the bigger your score.
          Shots can&apos;t be taken back.
        </p>
      </div>

      <div className="mt-6">
        {prompts.length === 0 ? (
          <div className="bk-panel p-8 text-center">
            <p className="text-bk-text-secondary text-sm">
              No prompts could be built right now — check back soon.
            </p>
          </div>
        ) : (
          <RareGame
            date={today}
            isAdmin={session.user.isAdmin === true}
            prompts={prompts}
            yesterdayHref={`/rare/results?date=${shiftDay(today, -1)}`}
          />
        )}
      </div>
    </main>
  );
}
