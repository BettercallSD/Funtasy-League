import { requireUser } from "@/lib/require-user";
import { shiftDay, utcDay } from "@/lib/rare/daily";
import { getMyDay } from "@/lib/rare/my-day";
import { puzzleNumber } from "@/lib/rare/scoring";
import { RareGame } from "@/components/rare-game";
import { GoalScene } from "@/components/goal-scene";

export default async function RarePage() {
  const session = await requireUser("/rare");
  const today = utcDay();
  const prompts = await getMyDay(session.user.id, today);

  return (
    <main className="relative flex-1 overflow-hidden">
      <GoalScene backdrop tier={null} />
      <div className="relative mx-auto w-full max-w-xl px-4 py-3">
        <div className="border-bk-champion flex items-baseline gap-2.5 border-l-4 pl-3">
          <h1 className="font-display text-xl font-bold uppercase">Worldie</h1>
          <p className="text-bk-text-muted truncate text-[11px] tracking-wider uppercase">
            #{puzzleNumber(today)} · niche answers score more
          </p>
        </div>

        <div className="mt-3">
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
      </div>
    </main>
  );
}
