"use client";

import { useState, useTransition } from "react";
import { saveDraftPrediction, lockInPrediction } from "@/lib/actions/prediction-actions";
import { DraggableTeamList, type TableZones } from "@/components/draggable-team-list";
import { CheckIcon, LockIcon } from "@/components/icons";

export interface PredictionTeam {
  id: string;
  name: string;
  shortName: string | null;
  crestUrl: string | null;
}

export function PredictionBoard({
  seasonId,
  initialTeams,
  readOnly,
  readOnlyReason,
  zones,
  accentBgClass = "bg-bk-text",
}: {
  seasonId: string;
  initialTeams: PredictionTeam[];
  readOnly: boolean;
  readOnlyReason?: string;
  zones?: TableZones;
  accentBgClass?: string;
}) {
  const [teams, setTeams] = useState(initialTeams);
  const [isDirty, setIsDirty] = useState(false);
  const [isPending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [savedMessage, setSavedMessage] = useState<string | null>(null);

  function handleSubmit(
    action: (seasonId: string, teamIds: string[]) => Promise<void>,
    successMessage: string,
  ) {
    setError(null);
    startTransition(async () => {
      try {
        await action(
          seasonId,
          teams.map((team) => team.id),
        );
        setIsDirty(false);
        setSavedMessage(successMessage);
      } catch (submitError) {
        setSavedMessage(null);
        setError(submitError instanceof Error ? submitError.message : "Something went wrong.");
      }
    });
  }

  return (
    <div>
      {readOnly && readOnlyReason && (
        <div className="border-bk-border-strong bg-bk-surface-raised text-bk-text-secondary mb-4 flex items-center gap-2.5 rounded-xl border px-4 py-3 text-sm">
          <LockIcon className="text-bk-text-muted h-4 w-4 shrink-0" />
          <span>{readOnlyReason}</span>
        </div>
      )}

      <DraggableTeamList
        teams={teams}
        onReorder={(next) => {
          setTeams(next);
          setIsDirty(true);
          setSavedMessage(null);
          setError(null);
        }}
        disabled={readOnly}
        zones={zones}
      />

      {!readOnly && (
        <div className="border-bk-border-strong bg-bk-surface-raised/95 sticky bottom-3 z-20 mt-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border px-4 py-3 shadow-2xl shadow-black/60 backdrop-blur-md">
          <div className="flex min-w-0 items-center gap-2 text-xs">
            {error ? (
              <span className="text-bk-bundesliga font-medium">{error}</span>
            ) : savedMessage ? (
              <span className="text-bk-serie-a flex items-center gap-1.5 font-medium">
                <CheckIcon className="h-3.5 w-3.5" />
                {savedMessage}
              </span>
            ) : isDirty ? (
              <span className="text-bk-champion flex items-center gap-1.5 font-medium">
                <span className="bg-bk-champion h-2 w-2 rounded-full" />
                Unsaved table changes
              </span>
            ) : (
              <span className="text-bk-text-secondary">
                Drag clubs to reorder · editable until lock
              </span>
            )}
          </div>

          <div className="flex shrink-0 items-center gap-2">
            <button
              type="button"
              disabled={isPending}
              onClick={() => handleSubmit(saveDraftPrediction, "Draft saved.")}
              className="font-display border-bk-border-strong bg-bk-surface-elevated text-bk-text hover:bg-bk-surface cursor-pointer rounded-lg border px-3.5 py-2 text-xs font-bold tracking-wide uppercase transition-colors disabled:opacity-50"
            >
              Save draft
            </button>
            <button
              type="button"
              disabled={isPending}
              onClick={() => handleSubmit(lockInPrediction, "Locked in — good luck!")}
              className={`font-display text-bk-bg inline-flex cursor-pointer items-center gap-1.5 rounded-lg px-4 py-2 text-xs font-bold tracking-wide uppercase transition-opacity hover:opacity-90 disabled:opacity-50 ${accentBgClass}`}
            >
              <LockIcon className="h-3.5 w-3.5" />
              {isPending ? "Saving…" : "Lock in table"}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
