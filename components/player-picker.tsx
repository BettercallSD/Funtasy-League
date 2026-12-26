"use client";

import { useEffect, useState, useTransition } from "react";
import { setAward } from "@/lib/actions/award-actions";
import type { AwardCategory } from "@/lib/generated/prisma/enums";
import { CheckIcon, ChevronDownIcon, SearchIcon, XIcon } from "@/components/icons";

export interface PlayerOption {
  id: string;
  name: string;
  teamName: string | null;
  crestUrl: string | null;
}

export interface PlayerPickerTeamOption {
  id: string;
  name: string;
}

export function PlayerPicker({
  seasonId,
  category,
  label,
  pointsLabel,
  u23Only,
  teams,
  popularPlayers,
  selected,
  disabled,
  onSelect,
}: {
  seasonId: string;
  category: AwardCategory;
  label: string;
  pointsLabel?: string;
  u23Only?: boolean;
  /** Lets the picker offer a "browse by club" dropdown alongside name search — for players whose name search doesn't surface (e.g. nickname spelling). */
  teams?: PlayerPickerTeamOption[];
  popularPlayers: PlayerOption[];
  selected: PlayerOption | null;
  disabled: boolean;
  /** Controlled mode (e.g. guest predictions): report the pick instead of persisting it via setAward. */
  onSelect?: (player: PlayerOption | null) => void;
}) {
  const [query, setQuery] = useState("");
  const [teamId, setTeamId] = useState("");
  const [isBrowseOpen, setIsBrowseOpen] = useState(false);
  const [results, setResults] = useState<PlayerOption[]>([]);
  const [isSearching, setIsSearching] = useState(false);
  const [isFocused, setIsFocused] = useState(false);
  const [isPending, startTransition] = useTransition();
  const [current, setCurrent] = useState(selected);
  const [error, setError] = useState<string | null>(null);

  const hasQuery = query.trim().length > 0;

  useEffect(() => {
    if (!hasQuery && !teamId) {
      return;
    }
    const controller = new AbortController();
    const timeout = setTimeout(
      () => {
        setIsSearching(true);
        const params = new URLSearchParams({
          q: query,
          u23Only: String(Boolean(u23Only)),
          seasonId,
        });
        if (teamId) params.set("teamId", teamId);
        fetch(`/api/players/search?${params}`, { signal: controller.signal })
          .then((res) => res.json())
          .then((data: PlayerOption[]) => setResults(data))
          .catch(() => {
            // aborted or network error — ignore, the next keystroke retries
          })
          .finally(() => setIsSearching(false));
      },
      // Debounce keystrokes, but a club pick from the dropdown should list
      // its roster immediately.
      hasQuery ? 250 : 0,
    );
    return () => {
      controller.abort();
      clearTimeout(timeout);
    };
  }, [query, hasQuery, teamId, u23Only, seasonId]);

  const displayedResults = !hasQuery && !teamId ? [] : results;

  function choose(player: PlayerOption) {
    setError(null);

    if (onSelect) {
      onSelect(player);
      setCurrent(player);
      setQuery("");
      setTeamId("");
      setIsBrowseOpen(false);
      setResults([]);
      return;
    }

    startTransition(async () => {
      try {
        await setAward(seasonId, category, player.id);
        setCurrent(player);
        setQuery("");
        setTeamId("");
        setIsBrowseOpen(false);
        setResults([]);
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
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-semibold">{current.name}</p>
            {current.teamName && (
              <p className="text-bk-text-secondary truncate text-xs">{current.teamName}</p>
            )}
          </div>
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
              onChange={(event) => setQuery(event.target.value)}
              onFocus={() => setIsFocused(true)}
              placeholder="Search players…"
              className="bk-input w-full py-2 pr-8 pl-8 text-sm"
            />
            {(hasQuery || teamId) && (
              <button
                type="button"
                aria-label="Clear search"
                onClick={() => {
                  setQuery("");
                  setTeamId("");
                  setIsBrowseOpen(false);
                  setResults([]);
                }}
                className="text-bk-text-muted hover:text-bk-text absolute right-2 cursor-pointer rounded p-0.5"
              >
                <XIcon className="h-3.5 w-3.5" />
              </button>
            )}
          </div>

          {teams && teams.length > 0 && (
            <div>
              <button
                type="button"
                onClick={() =>
                  setIsBrowseOpen((open) => {
                    const next = !open;
                    if (!next) {
                      setTeamId("");
                      setResults([]);
                    }
                    return next;
                  })
                }
                className="text-bk-text-muted hover:text-bk-text-secondary flex w-full cursor-pointer items-center justify-between px-0.5 text-[11px] font-medium transition-colors"
              >
                <span>Browse by club</span>
                <ChevronDownIcon
                  className={`h-3.5 w-3.5 transition-transform ${isBrowseOpen ? "rotate-180" : ""}`}
                />
              </button>

              {isBrowseOpen && (
                <select
                  value={teamId}
                  onChange={(event) => setTeamId(event.target.value)}
                  className="bk-input mt-1.5 w-full px-2.5 py-2 text-xs"
                >
                  <option value="">Choose a club…</option>
                  {teams.map((team) => (
                    <option key={team.id} value={team.id}>
                      {team.name}
                    </option>
                  ))}
                </select>
              )}
            </div>
          )}

          {isFocused && !hasQuery && !teamId && popularPlayers.length > 0 && (
            <div>
              <p className="text-bk-text-muted text-[11px]">Popular picks</p>
              <div className="mt-1.5 flex flex-wrap gap-1.5">
                {popularPlayers.slice(0, 3).map((player) => (
                  <button
                    key={player.id}
                    type="button"
                    disabled={isPending}
                    onClick={() => choose(player)}
                    className="border-bk-border-strong bg-bk-surface-raised hover:bg-bk-surface-elevated text-bk-text inline-flex cursor-pointer items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-medium transition-colors disabled:opacity-50"
                  >
                    {player.crestUrl && (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={player.crestUrl}
                        alt=""
                        width={14}
                        height={14}
                        className="h-3.5 w-3.5 object-contain"
                      />
                    )}
                    {player.name}
                  </button>
                ))}
              </div>
            </div>
          )}

          {isSearching && <p className="text-bk-text-muted text-xs">Searching…</p>}

          {displayedResults.length > 0 && (
            <ul className="border-bk-border-strong bg-bk-bg divide-bk-border max-h-56 divide-y overflow-y-auto rounded-lg border">
              {displayedResults.map((player) => (
                <li key={player.id}>
                  <button
                    type="button"
                    disabled={isPending}
                    onClick={() => choose(player)}
                    className="hover:bg-bk-surface-raised flex w-full cursor-pointer items-center gap-2.5 px-3 py-2 text-left text-sm transition-colors disabled:opacity-50"
                  >
                    {player.crestUrl && (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={player.crestUrl}
                        alt=""
                        width={18}
                        height={18}
                        className="h-4.5 w-4.5 shrink-0 object-contain"
                      />
                    )}
                    <span className="min-w-0 flex-1 truncate font-medium">{player.name}</span>
                    {player.teamName && (
                      <span className="text-bk-text-muted shrink-0 text-xs">{player.teamName}</span>
                    )}
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}

      {error && <p className="text-bk-bundesliga mt-2 text-xs">{error}</p>}
    </div>
  );
}
