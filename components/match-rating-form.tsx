"use client";

import { useMemo, useState, useTransition } from "react";
import { submitMatchRatings } from "@/lib/actions/match-rating-actions";
import { CheckIcon, SearchIcon, UserIcon } from "@/components/icons";

export interface RatePerson {
  /** `p:<playerId>` or `c:<coachId>` */
  key: string;
  name: string;
  detail: string | null;
  isManager: boolean;
  /** Community average + votes, only passed once enough votes exist. */
  communityAverage: number | null;
  communityVotes: number;
}

export interface RateTeam {
  teamId: string;
  name: string;
  crestUrl: string | null;
  people: RatePerson[];
}

type Role = "STARTER" | "SUBSTITUTE" | "MANAGER";
type Selection = { role: Role; score: number };

function scoreColorClass(score: number, active: boolean): string {
  if (!active) {
    return "border-bk-border bg-bk-bg text-bk-text-secondary hover:border-bk-border-strong hover:text-bk-text";
  }
  if (score >= 9) return "border-sky-400/60 bg-sky-500 text-slate-950 font-bold";
  if (score >= 7) return "border-bk-serie-a/60 bg-bk-serie-a text-slate-950 font-bold";
  if (score >= 5) return "border-amber-400/60 bg-amber-400 text-slate-950 font-bold";
  return "border-bk-bundesliga/60 bg-bk-bundesliga text-white font-bold";
}

function fanBadgeClass(score: number): string {
  if (score >= 8.5) return "text-sky-300";
  if (score >= 7) return "text-bk-serie-a";
  if (score >= 5.5) return "text-amber-300";
  return "text-bk-bundesliga";
}

export function MatchRatingForm({
  matchId,
  teams,
  initial,
}: {
  matchId: string;
  teams: RateTeam[];
  initial: Record<string, Selection>;
}) {
  const [selections, setSelections] = useState<Record<string, Selection>>(initial);
  const [filter, setFilter] = useState("");
  const [isPending, startTransition] = useTransition();
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);

  const ratedCount = Object.keys(selections).length;
  const needle = filter.trim().toLowerCase();

  const visibleTeams = useMemo(
    () =>
      teams.map((team) => ({
        ...team,
        people: team.people.filter(
          (person) => needle === "" || person.name.toLowerCase().includes(needle),
        ),
      })),
    [teams, needle],
  );

  function setRole(person: RatePerson, role: Role) {
    setMessage(null);
    setSelections((current) => {
      const existing = current[person.key];
      if (existing && existing.role === role && !person.isManager) {
        const next = { ...current };
        delete next[person.key];
        return next;
      }
      return { ...current, [person.key]: { role, score: existing?.score ?? 6 } };
    });
  }

  function setScore(person: RatePerson, score: number) {
    setMessage(null);
    setSelections((current) => ({
      ...current,
      [person.key]: {
        role: current[person.key]?.role ?? (person.isManager ? "MANAGER" : "STARTER"),
        score,
      },
    }));
  }

  function clearPerson(key: string) {
    setSelections((current) => {
      const next = { ...current };
      delete next[key];
      return next;
    });
  }

  function handleSubmit() {
    setMessage(null);
    const ratings = Object.entries(selections).map(([key, selection]) => ({
      ...(key.startsWith("p:") ? { playerId: key.slice(2) } : { coachId: key.slice(2) }),
      role: selection.role,
      score: selection.score,
    }));
    startTransition(async () => {
      try {
        await submitMatchRatings({ matchId, ratings });
        setMessage({
          ok: true,
          text: `Saved ${ratings.length} rating${ratings.length === 1 ? "" : "s"}.`,
        });
      } catch (error) {
        setMessage({
          ok: false,
          text: error instanceof Error ? error.message : "Something went wrong.",
        });
      }
    });
  }

  return (
    <div>
      <div className="relative flex items-center">
        <SearchIcon className="text-bk-text-muted pointer-events-none absolute left-3 h-4 w-4" />
        <input
          type="search"
          value={filter}
          onChange={(event) => setFilter(event.target.value)}
          placeholder="Filter players or managers…"
          className="bk-input w-full py-2.5 pr-3 pl-9 text-sm"
        />
      </div>

      <div className="mt-4 grid gap-5 md:grid-cols-2">
        {visibleTeams.map((team) => (
          <section key={team.teamId}>
            <h3 className="font-display mb-2.5 flex items-center gap-2 text-lg font-bold tracking-wide uppercase">
              {team.crestUrl && (
                // eslint-disable-next-line @next/next/no-img-element -- external club crest
                <img src={team.crestUrl} alt="" className="h-6 w-6 object-contain" />
              )}
              {team.name}
            </h3>
            <ul className="bk-panel divide-bk-border divide-y overflow-hidden">
              {team.people.map((person) => {
                const selection = selections[person.key];
                return (
                  <li
                    key={person.key}
                    className={`p-3 transition-colors ${
                      selection ? "bg-bk-surface-raised" : "bg-bk-surface"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="min-w-0">
                        <p className="flex items-center gap-1.5 truncate text-sm font-medium">
                          {person.isManager && (
                            <UserIcon className="text-bk-champion h-3.5 w-3.5 shrink-0" />
                          )}
                          <span className="truncate">{person.name}</span>
                        </p>
                        <p className="text-bk-text-muted text-xs">
                          {person.isManager ? "Manager" : (person.detail ?? "Squad")}
                          {person.communityAverage !== null && (
                            <>
                              {" · fans "}
                              <span
                                className={`font-semibold tabular-nums ${fanBadgeClass(person.communityAverage)}`}
                              >
                                {person.communityAverage}
                              </span>{" "}
                              ({person.communityVotes})
                            </>
                          )}
                        </p>
                      </div>
                      <div className="flex shrink-0 gap-1">
                        {person.isManager ? (
                          selection ? (
                            <button
                              type="button"
                              onClick={() => clearPerson(person.key)}
                              className="text-bk-text-muted hover:text-bk-text cursor-pointer rounded-md px-2 py-1 text-xs font-medium underline"
                            >
                              Clear
                            </button>
                          ) : (
                            <button
                              type="button"
                              onClick={() => setRole(person, "MANAGER")}
                              className="border-bk-border-strong bg-bk-surface-elevated hover:bg-bk-surface-raised cursor-pointer rounded-lg border px-3 py-1 text-xs font-semibold transition-colors"
                            >
                              Rate
                            </button>
                          )
                        ) : (
                          (["STARTER", "SUBSTITUTE"] as const).map((role) => (
                            <button
                              key={role}
                              type="button"
                              onClick={() => setRole(person, role)}
                              aria-pressed={selection?.role === role}
                              className={`cursor-pointer rounded-lg border px-2.5 py-1 text-xs font-semibold transition-colors ${
                                selection?.role === role
                                  ? "bg-bk-text text-bk-bg border-transparent"
                                  : "border-bk-border bg-bk-bg text-bk-text-secondary hover:border-bk-border-strong hover:text-bk-text"
                              }`}
                            >
                              {role === "STARTER" ? "Started" : "Sub"}
                            </button>
                          ))
                        )}
                      </div>
                    </div>
                    {selection && (
                      <div
                        className="mt-2.5 grid grid-cols-10 gap-1"
                        role="group"
                        aria-label="Score"
                      >
                        {Array.from({ length: 10 }, (_, index) => index + 1).map((value) => (
                          <button
                            key={value}
                            type="button"
                            onClick={() => setScore(person, value)}
                            aria-pressed={selection.score === value}
                            className={`font-display h-8 cursor-pointer rounded-md border text-sm font-semibold tabular-nums transition-all ${scoreColorClass(value, selection.score === value)}`}
                          >
                            {value}
                          </button>
                        ))}
                      </div>
                    )}
                  </li>
                );
              })}
              {team.people.length === 0 && (
                <li className="text-bk-text-muted p-4 text-center text-xs">
                  No one matches that search.
                </li>
              )}
            </ul>
          </section>
        ))}
      </div>

      <div className="border-bk-border-strong bg-bk-surface-raised/95 sticky bottom-3 z-20 mt-6 flex flex-wrap items-center justify-between gap-3 rounded-xl border px-4 py-3 shadow-2xl shadow-black/60 backdrop-blur-md">
        <p
          className={`flex items-center gap-1.5 text-xs font-medium ${
            message
              ? message.ok
                ? "text-bk-serie-a"
                : "text-bk-bundesliga"
              : "text-bk-text-secondary"
          }`}
        >
          {message?.ok && <CheckIcon className="h-3.5 w-3.5" />}
          {message ? message.text : `${ratedCount} rated — pick Started or Sub, then score 1–10.`}
        </p>
        <button
          type="button"
          onClick={handleSubmit}
          disabled={isPending}
          className="font-display bg-bk-text text-bk-bg cursor-pointer rounded-lg px-5 py-2 text-xs font-bold tracking-wide uppercase transition-opacity hover:opacity-90 disabled:opacity-50"
        >
          {isPending ? "Saving…" : "Save ratings"}
        </button>
      </div>
    </div>
  );
}
