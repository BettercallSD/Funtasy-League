import Link from "next/link";
import { notFound } from "next/navigation";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { getLeague, LEAGUE_ACCENT_CLASSES } from "@/lib/leagues";
import { formatSeasonYear } from "@/lib/format-season";
import { claimGuestPrediction } from "@/lib/actions/claim-actions";
import { CrownIcon } from "@/components/icons";

function formatCategoryLabel(category: string): string {
  return category
    .toLowerCase()
    .split("_")
    .map((word) => word[0].toUpperCase() + word.slice(1))
    .join(" ");
}

export default async function GuestResultPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;

  const prediction = await prisma.prediction.findUnique({
    where: { guestToken: token },
    include: {
      season: { include: { league: true } },
      tableEntries: { include: { team: true }, orderBy: { predictedPosition: "asc" } },
      awards: { include: { player: true, team: true } },
    },
  });
  if (!prediction || !prediction.isGuest) notFound();

  const leagueConfig = getLeague(prediction.season.league.slug);
  const accent = leagueConfig ? LEAGUE_ACCENT_CLASSES[leagueConfig.slug] : null;

  const session = await auth();
  const canClaim = Boolean(session?.user?.id) && !prediction.claimed;
  const claimAction = claimGuestPrediction.bind(null, token);

  return (
    <main className="mx-auto w-full max-w-4xl flex-1 px-4 py-6 sm:py-10">
      <div
        className={accent ? `border-l-4 ${accent.border} pl-4` : "border-bk-text border-l-4 pl-4"}
      >
        <p
          className={`font-display text-xs font-bold tracking-widest uppercase ${accent?.text ?? "text-bk-text-secondary"}`}
        >
          {prediction.season.league.name} · {formatSeasonYear(prediction.season.year)}
        </p>
        <h1 className="font-display mt-0.5 text-3xl font-bold uppercase sm:text-4xl">
          Guest Prediction
        </h1>
        {prediction.submittedLabel && (
          <p className="text-bk-text-secondary mt-1 text-sm">{prediction.submittedLabel}</p>
        )}
      </div>

      <div className="bk-panel mt-5 flex flex-wrap items-center justify-between gap-3 p-4 text-sm">
        <p className="text-bk-text-secondary">
          Personal, share-only result — never counts on any leaderboard.{" "}
          <Link
            href={`/predict/${prediction.season.league.slug}`}
            className={`font-semibold hover:underline ${accent?.text ?? "text-bk-text"}`}
          >
            Make a real prediction
          </Link>{" "}
          to compete.
        </p>

        {canClaim && (
          <form action={claimAction}>
            <button
              type="submit"
              className="font-display border-bk-border-strong bg-bk-surface-elevated hover:bg-bk-surface-raised cursor-pointer rounded-lg border px-4 py-2 text-xs font-bold tracking-wide uppercase transition-colors"
            >
              Claim to my account
            </button>
          </form>
        )}
        {!session?.user && (
          <Link
            href={`/signin?callbackUrl=${encodeURIComponent(`/guest/result/${token}`)}`}
            className="font-display bg-bk-text text-bk-bg rounded-lg px-4 py-2 text-xs font-bold tracking-wide uppercase"
          >
            Sign in to claim
          </Link>
        )}
      </div>

      {prediction.claimed && (
        <p className="border-bk-serie-a/35 bg-bk-serie-a/10 text-bk-serie-a mt-4 rounded-xl border px-4 py-3 text-xs font-medium">
          This prediction has been claimed and saved as personal history.
        </p>
      )}

      <div className="mt-6 grid items-start gap-6 md:grid-cols-[minmax(0,1.2fr)_minmax(0,0.9fr)]">
        <section>
          <h2 className="font-display mb-3 text-lg font-bold tracking-wide uppercase">
            Predicted Table
          </h2>
          <ol className="bk-panel divide-bk-border divide-y overflow-hidden">
            {prediction.tableEntries.map((entry) => (
              <li
                key={entry.id}
                className={`flex items-center gap-3 px-3.5 py-2.5 ${
                  entry.predictedPosition === 1 ? "bg-bk-champion/[0.06]" : "bg-bk-surface"
                }`}
              >
                <span
                  className={`font-display w-6 text-center text-sm font-bold tabular-nums ${
                    entry.predictedPosition === 1 ? "text-bk-champion" : "text-bk-text-muted"
                  }`}
                >
                  {entry.predictedPosition}
                </span>
                {entry.team.crestUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element -- external club crest
                  <img
                    src={entry.team.crestUrl}
                    alt=""
                    width={22}
                    height={22}
                    className="h-5.5 w-5.5 shrink-0 object-contain"
                  />
                ) : (
                  <span className="bg-bk-surface-elevated h-5.5 w-5.5 shrink-0 rounded-full" />
                )}
                <span className="flex flex-1 items-center gap-1.5 truncate text-sm font-medium">
                  <span className="truncate">{entry.team.name}</span>
                  {entry.predictedPosition === 1 && (
                    <CrownIcon className="text-bk-champion h-3.5 w-3.5 shrink-0" />
                  )}
                </span>
              </li>
            ))}
          </ol>
        </section>

        {prediction.awards.length > 0 && (
          <section>
            <h2 className="font-display mb-3 text-lg font-bold tracking-wide uppercase">
              Award Picks
            </h2>
            <ul className="bk-panel divide-bk-border divide-y overflow-hidden">
              {prediction.awards.map((award) => (
                <li
                  key={award.id}
                  className="bg-bk-surface flex items-center justify-between gap-3 px-4 py-3 text-sm"
                >
                  <span className="text-bk-text-secondary text-xs">
                    {formatCategoryLabel(award.category)}
                  </span>
                  <span className="truncate font-semibold">
                    {award.player?.name ?? award.team?.name}
                  </span>
                </li>
              ))}
            </ul>
          </section>
        )}
      </div>
    </main>
  );
}
