"use client";

import { useState, useTransition } from "react";
import { setAward } from "@/lib/actions/award-actions";
import type { AwardCategory } from "@/lib/generated/prisma/enums";
import { CheckIcon, SearchIcon, XIcon } from "@/components/icons";

export interface TeamOption {
  id: string;
  name: string;
  crestUrl: string | null;
}

export function TeamPicker({
  seasonId,
  category,
  label,
  pointsLabel,
  teams,
  selected,
  disabled,
  onSelect,
}: {
  seasonId: string;
  category: AwardCategory;
  label: string;
  pointsLabel?: string;
  teams: TeamOption[];
  selected: TeamOption | null;
  disabled: boolean;
  /** Controlled mode (e.g. guest predictions): report the pick instead of persisting it via setAward. */
  onSelect?: (team: TeamOption | null) => void;
}) {
  const [query, setQuery] = useState("");
  const [isOpen, setIsOpen] = useState(false);
  const [current, setCurrent] = useState(selected);
  const [isPending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);

  const filtered = teams.filter((team) => team.name.toLowerCase().includes(query.toLowerCase()));

  function choose(team: TeamOption) {
    setError(null);

    if (onSelect) {
      onSelect(team);
      setCurrent(team);
      setQuery("");
      setIsOpen(false);
      return;
    }

    startTransition(async () => {
      try {
        await setAward(seasonId, category, team.id);
        setCurrent(team);
        setQuery("");
        setIsOpen(false);
      } catch (submitError) {
        setError(submitError instanceof Error ? submitError.message : "Something went wrong.");
      }
    });
  }

  return (
    <div
      className={`rounded-xl border p-3.5 transition-colors ${
        current
          ? "border-bk-serie-a/35 bg-bk-surface"
          : "border-bk-border bg-bk-surface hover:border-bk-border-strong"
      }`}
    >
      <div className="flex items-center justify-between gap-2">
        <h3 className="font-display flex items-center gap-1.5 text-sm font-bold tracking-wide uppercase">
          {current && <CheckIcon className="text-bk-serie-a h-3.5 w-3.5 shrink-0" />}
          {label}
        </h3>
        {pointsLabel && (
          <span
            className={`font-display rounded-md px-1.5 py-0.5 text-[10px] font-bold tracking-wider uppercase ${
              pointsLabel === "Hot take"
                ? "bg-bk-surface-elevated text-bk-text-muted"
                : "bg-bk-champion/12 text-bk-champion"
            }`}
          >
            {pointsLabel}
          </span>
        )}
      </div>

      {current && (
        <div className="bg-bk-surface-raised border-bk-border mt-2.5 flex items-center gap-2.5 rounded-lg border p-2.5">
          {current.crestUrl ? (
            // eslint-disable-next-line @next/next/no-img-element -- arbitrary crest URLs, not in next/image's remote allowlist
            <img
              src={current.crestUrl}
              alt=""
              width={24}
              height={24}
              className="h-6 w-6 shrink-0 object-contain"
            />
          ) : (
            <span className="bg-bk-surface-elevated h-6 w-6 shrink-0 rounded-full" />
          )}
          <span className="min-w-0 flex-1 truncate text-sm font-semibold">{current.name}</span>
          {!disabled && (
            <button
              type="button"
              onClick={() => {
                setCurrent(null);
                onSelect?.(null);
              }}
              className="text-bk-text-muted hover:text-bk-text hover:bg-bk-surface-elevated shrink-0 cursor-pointer rounded-md px-2 py-1 text-xs font-medium transition-colors"
            >
              Change
            </button>
          )}
        </div>
      )}

      {!disabled && !current && (
        <div className="mt-2.5 space-y-2">
          <div className="relative flex items-center">
            <SearchIcon className="text-bk-text-muted pointer-events-none absolute left-2.5 h-3.5 w-3.5" />
            <input
              type="text"
              value={query}
              onFocus={() => setIsOpen(true)}
              onChange={(event) => {
                setQuery(event.target.value);
                setIsOpen(true);
              }}
              placeholder="Search or pick a club…"
              className="bk-input w-full py-2 pr-8 pl-8 text-sm"
            />
            {(isOpen || query) && (
              <button
                type="button"
                aria-label="Close list"
                onClick={() => {
                  setQuery("");
                  setIsOpen(false);
                }}
                className="text-bk-text-muted hover:text-bk-text absolute right-2 cursor-pointer rounded p-0.5"
              >
                <XIcon className="h-3.5 w-3.5" />
              </button>
            )}
          </div>

          {isOpen && (
            <ul className="border-bk-border-strong bg-bk-bg divide-bk-border max-h-48 divide-y overflow-y-auto rounded-lg border">
              {filtered.map((team) => (
                <li key={team.id}>
                  <button
                    type="button"
                    disabled={isPending}
                    onClick={() => choose(team)}
                    className="hover:bg-bk-surface-raised flex w-full cursor-pointer items-center gap-2.5 px-3 py-2 text-left text-sm transition-colors disabled:opacity-50"
                  >
                    {team.crestUrl && (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={team.crestUrl}
                        alt=""
                        width={18}
                        height={18}
                        className="h-4.5 w-4.5 shrink-0 object-contain"
                      />
                    )}
                    <span className="truncate font-medium">{team.name}</span>
                  </button>
                </li>
              ))}
              {filtered.length === 0 && (
                <li className="text-bk-text-muted px-3 py-2 text-xs">No clubs match.</li>
              )}
            </ul>
          )}
        </div>
      )}

      {error && <p className="text-bk-bundesliga mt-2 text-xs">{error}</p>}
    </div>
  );
}
