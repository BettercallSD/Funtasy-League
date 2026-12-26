"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { DraggableTeamList, type TableZones } from "@/components/draggable-team-list";
import {
  AwardPicks,
  type AwardSelections,
  type PopularPlayerPicks,
} from "@/components/award-picks";
import type { PredictionTeam } from "@/components/prediction-board";
import type { TeamOption } from "@/components/team-picker";
import type { PlayerOption } from "@/components/player-picker";
import { TurnstileWidget } from "@/components/turnstile-widget";
import { submitGuestPrediction } from "@/lib/actions/guest-prediction-actions";

// Unlike the authenticated flow (persists every drag/pick immediately),
// guests build the whole prediction in local state and submit it in one
// shot — that single submission is what CLAUDE.md gates on Turnstile.
export function GuestPredictionForm({
  slug,
  seasonId,
  initialTeams,
  awardTeams,
  popular,
  zones,
  accentBgClass = "bg-bk-text",
}: {
  slug: string;
  seasonId: string;
  initialTeams: PredictionTeam[];
  awardTeams: TeamOption[];
  popular: PopularPlayerPicks;
  zones?: TableZones;
  accentBgClass?: string;
}) {
  const [teams, setTeams] = useState(initialTeams);
  const [selections, setSelections] = useState<AwardSelections>({});
  const [turnstileToken, setTurnstileToken] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [showConfirm, setShowConfirm] = useState(false);

  const awardsPickedCount = Object.values(selections).filter(Boolean).length;

  function handleAwardChange(
    field: keyof AwardSelections,
    value: PlayerOption | TeamOption | null,
  ) {
    setSelections((current) => ({ ...current, [field]: value ?? undefined }));
  }

  function handleFinalizeClick() {
    setError(null);
    if (!turnstileToken) {
      setError("Please complete the verification challenge.");
      return;
    }
    setShowConfirm(true);
  }

  function handleConfirmSubmit() {
    setShowConfirm(false);
    if (!turnstileToken) return;
    startTransition(async () => {
      try {
        await submitGuestPrediction({
          seasonId,
          teamIds: teams.map((team) => team.id),
          goldenBootPlayerId: selections.goldenBoot?.id,
          mostAssistsPlayerId: selections.mostAssists?.id,
          youngPlayerPlayerId: selections.youngPlayer?.id,
          emergingPlayerPlayerId: selections.emergingPlayer?.id,
          surpriseTeamId: selections.surpriseTeam?.id,
          disappointingTeamId: selections.disappointingTeam?.id,
          turnstileToken,
        });
      } catch (submitError) {
        setError(submitError instanceof Error ? submitError.message : "Something went wrong.");
      }
    });
  }

  return (
    <div>
      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1.2fr)_minmax(0,0.95fr)]">
        <section>
          <div className="mb-3 flex items-center justify-between">
            <h2 className="font-display text-bk-text text-lg font-bold tracking-wide uppercase">
              Final Table
            </h2>
            <span className="text-bk-text-muted text-xs">{teams.length} clubs · drag to order</span>
          </div>
          <DraggableTeamList teams={teams} onReorder={setTeams} zones={zones} />
        </section>

        <section className="lg:sticky lg:top-20">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="font-display text-bk-text text-lg font-bold tracking-wide uppercase">
              Award Predictions
            </h2>
            <span className="text-bk-text-muted text-xs tabular-nums">
              {awardsPickedCount}/6 picked
            </span>
          </div>
          <AwardPicks
            seasonId={seasonId}
            teams={awardTeams}
            popular={popular}
            selections={selections}
            disabled={false}
            layout="stack"
            onAwardChange={handleAwardChange}
          />

          <div className="bk-panel mt-4 space-y-3 p-4">
            <TurnstileWidget onVerify={setTurnstileToken} />
            <button
              type="button"
              disabled={isPending}
              onClick={handleFinalizeClick}
              className={`font-display text-bk-bg w-full cursor-pointer rounded-xl px-5 py-3 text-sm font-bold tracking-wide uppercase transition-opacity hover:opacity-90 disabled:opacity-50 ${accentBgClass}`}
            >
              {isPending ? "Submitting…" : "Finalize guest prediction"}
            </button>
            {error && <p className="text-bk-bundesliga text-xs font-medium">{error}</p>}
          </div>
        </section>
      </div>

      {showConfirm && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 px-4 backdrop-blur-sm">
          <div className="border-bk-border-strong bg-bk-surface-raised w-full max-w-sm rounded-2xl border p-6 shadow-2xl">
            <h3 className="font-display text-xl font-bold uppercase">Before you finish…</h3>
            <p className="text-bk-text-secondary mt-2 text-sm leading-relaxed">
              This won&apos;t be saved to an account — you&apos;ll get a link to your result, but if
              you lose it, it&apos;s gone for good. Sign in first if you want it saved and easy to
              find later.
            </p>
            <div className="mt-5 flex flex-wrap items-center justify-end gap-2.5">
              <Link
                href={`/predict/${slug}`}
                className="font-display border-bk-border-strong bg-bk-surface-elevated rounded-lg border px-4 py-2 text-xs font-bold tracking-wide uppercase"
              >
                Sign in instead
              </Link>
              <button
                type="button"
                onClick={handleConfirmSubmit}
                className="font-display bg-bk-text text-bk-bg cursor-pointer rounded-lg px-4 py-2 text-xs font-bold tracking-wide uppercase"
              >
                Continue as guest
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
