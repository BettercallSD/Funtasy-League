import Link from "next/link";
import { requireUser } from "@/lib/require-user";
import { prisma } from "@/lib/prisma";
import { formatSeasonYear } from "@/lib/format-season";
import { computeAccuracy, parseScoreBreakdown } from "@/lib/prediction-accuracy";
import { getCurrentSeasonYear } from "@/lib/current-season-year";
import { UsernameForm } from "@/components/username-form";
import { ArrowRightIcon, CheckIcon, LockIcon, UserIcon } from "@/components/icons";

export default async function MyPredictionsPage() {
  const session = await requireUser("/me");

  const [predictions, claimedGuestPrediction, currentUser, currentSeasonYear] = await Promise.all([
    prisma.prediction.findMany({
      where: { userId: session.user.id, isGuest: false },
      include: { season: { include: { league: true } } },
      orderBy: [{ season: { year: "desc" } }],
    }),
    prisma.prediction.findUnique({
      where: { claimedByUserId: session.user.id },
      include: { season: { include: { league: true } } },
    }),
    prisma.user.findUnique({ where: { id: session.user.id } }),
    getCurrentSeasonYear(),
  ]);

  const usernameLocked =
    currentSeasonYear !== null && currentUser?.usernameChangedForYear === currentSeasonYear;

  return (
    <main className="mx-auto w-full max-w-3xl flex-1 px-4 py-6 sm:py-10">
      <div className="border-bk-text border-l-4 pl-4">
        <p className="font-display text-bk-text-secondary text-xs font-bold tracking-widest uppercase">
          Account
        </p>
        <h1 className="font-display mt-0.5 text-3xl font-bold uppercase sm:text-4xl">
          My Predictions
        </h1>
      </div>

      <section className="bk-panel mt-6 p-5">
        <div className="flex items-start gap-3">
          <div className="bg-bk-surface-elevated border-bk-border text-bk-text-secondary flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border">
            <UserIcon className="h-5 w-5" />
          </div>
          <div className="min-w-0 flex-1">
            <p className="font-display text-bk-text text-sm font-bold tracking-wider uppercase">
              Display Username
            </p>
            <p className="text-bk-text-secondary mt-0.5 text-xs">
              Shown everywhere instead of your Google name — leaderboards, friend leagues, and
              recaps.
            </p>
            {usernameLocked ? (
              <p className="text-bk-text-muted mt-3 flex items-center gap-1.5 text-xs italic">
                <LockIcon className="h-3.5 w-3.5 shrink-0" />
                Already changed this season — resets next season.
              </p>
            ) : (
              <UsernameForm currentUsername={currentUser?.username ?? null} />
            )}
          </div>
        </div>
      </section>

      <section className="mt-8">
        <h2 className="font-display mb-3 text-lg font-bold tracking-wide uppercase">
          Season Entries ({predictions.length})
        </h2>

        {predictions.length === 0 ? (
          <div className="bk-panel p-8 text-center">
            <p className="text-bk-text-secondary text-sm">
              You haven&apos;t made any predictions yet.
            </p>
            <Link
              href="/leagues/premier-league"
              className="font-display bg-bk-text text-bk-bg mt-4 inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-bold tracking-wide uppercase"
            >
              Pick a league
              <ArrowRightIcon className="h-3.5 w-3.5" />
            </Link>
          </div>
        ) : (
          <ul className="bk-panel divide-bk-border divide-y overflow-hidden">
            {predictions.map((prediction) => {
              const isFinalized = prediction.season.status === "FINALIZED";
              const breakdown = isFinalized
                ? parseScoreBreakdown(prediction.finalScoreBreakdown)
                : null;
              const accuracy = breakdown
                ? computeAccuracy(breakdown, {
                    topBracketSize:
                      prediction.season.championsLeagueSlots +
                      prediction.season.europaLeagueSlots +
                      prediction.season.conferenceLeagueSlots,
                    relegationSize:
                      prediction.season.directRelegationCount +
                      prediction.season.playoffRelegationCount,
                  })
                : null;

              return (
                <li
                  key={prediction.id}
                  className="bg-bk-surface hover:bg-bk-surface-raised flex items-center justify-between gap-4 p-4 text-sm transition-colors"
                >
                  <div className="min-w-0">
                    <Link
                      href={`/predict/${prediction.season.league.slug}`}
                      className="font-display text-lg font-bold hover:underline"
                    >
                      {prediction.season.league.name} · {formatSeasonYear(prediction.season.year)}
                    </Link>
                    <div className="mt-1 flex flex-wrap items-center gap-2 text-xs">
                      <span
                        className={`inline-flex items-center gap-1 rounded-md px-2 py-0.5 font-medium ${
                          prediction.lockedAt
                            ? "bg-bk-serie-a/12 text-bk-serie-a"
                            : "bg-bk-surface-elevated text-bk-text-muted"
                        }`}
                      >
                        {prediction.lockedAt ? (
                          <>
                            <CheckIcon className="h-3 w-3" />
                            Locked {prediction.lockedAt.toLocaleDateString()}
                          </>
                        ) : (
                          "Draft"
                        )}
                      </span>
                      {accuracy && (
                        <span className="text-bk-text-secondary tabular-nums">
                          {accuracy.correct}/{accuracy.total} right
                        </span>
                      )}
                      {isFinalized && (
                        <Link
                          href={`/leagues/${prediction.season.league.slug}/recap`}
                          className="text-bk-champion font-semibold hover:underline"
                        >
                          See recap →
                        </Link>
                      )}
                    </div>
                  </div>
                  <div className="shrink-0 text-right">
                    <span className="font-display block text-2xl font-bold tabular-nums">
                      {prediction.finalScore ?? prediction.projectedScore ?? "—"}
                    </span>
                    <span className="text-bk-text-muted text-[10px] tracking-wider uppercase">
                      {isFinalized ? "Final" : "Proj"}
                    </span>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      {claimedGuestPrediction && (
        <section className="mt-8">
          <h2 className="font-display text-lg font-bold tracking-wide uppercase">
            Claimed Guest Prediction
          </h2>
          <p className="text-bk-text-muted mt-0.5 text-xs">
            Personal history only — never counted on any leaderboard.
          </p>
          <Link
            href={`/guest/result/${claimedGuestPrediction.guestToken}`}
            className="bk-panel hover:bg-bk-surface-raised mt-3 flex items-center justify-between gap-3 p-4 text-sm transition-colors"
          >
            <span className="font-display text-base font-bold">
              {claimedGuestPrediction.season.league.name} ·{" "}
              {formatSeasonYear(claimedGuestPrediction.season.year)}
            </span>
            <span className="text-bk-text-secondary text-xs">
              {claimedGuestPrediction.submittedLabel}
            </span>
          </Link>
        </section>
      )}
    </main>
  );
}
