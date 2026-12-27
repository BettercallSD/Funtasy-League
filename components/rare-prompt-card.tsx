"use client";

import { useCallback, useEffect, useRef, useState, useTransition, type FormEvent } from "react";
import { skipRarePick, submitRarePick, type RareReveal } from "@/lib/actions/rare-actions";
import { QUESTION_SECONDS } from "@/lib/rare/scoring";
import { unlockAudio } from "@/lib/rare/crowd-sound";

export interface RareOption {
  id: string;
  name: string;
  teamName: string | null;
  crestUrl: string | null;
}

type Phase =
  | { kind: "idle" }
  | { kind: "checking" }
  | { kind: "confirm"; option: RareOption }
  | { kind: "choose"; options: RareOption[] }
  | { kind: "none" };

function readDeadline(promptId: string): number {
  const key = `rare-deadline:${promptId}`;
  try {
    const saved = Number(window.localStorage.getItem(key));
    if (Number.isFinite(saved) && saved > 0) return saved;
    const fresh = Date.now() + QUESTION_SECONDS * 1000;
    window.localStorage.setItem(key, String(fresh));
    return fresh;
  } catch {
    return Date.now() + QUESTION_SECONDS * 1000;
  }
}

const TIMER_BLOCKS = 24;

export function RarePromptCard({
  promptId,
  text,
  kind,
  onAnswered,
  onTimeUp,
}: {
  promptId: string;
  text: string;
  kind: "PLAYER" | "TEAM" | "TRIVIA";
  onAnswered: (option: RareOption, reveal: RareReveal) => void;
  /** The question ended with no answer: clock ran out, or the player passed. */
  onTimeUp: (gaveUp: boolean) => void;
}) {
  const [query, setQuery] = useState("");
  const [phase, setPhase] = useState<Phase>({ kind: "idle" });
  const [misses, setMisses] = useState(0);
  const [confirmSkip, setConfirmSkip] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isShooting, startShooting] = useTransition();

  const [secondsLeft, setSecondsLeft] = useState(QUESTION_SECONDS);
  const shootingRef = useRef(false);
  const finishedRef = useRef(false);

  const handleTimeUp = useCallback(
    async (gaveUp = false) => {
      if (finishedRef.current || shootingRef.current) return;
      finishedRef.current = true;
      try {
        await skipRarePick({ promptId });
      } catch {
        // handled on reload
      }
      onTimeUp(gaveUp);
    },
    [promptId, onTimeUp],
  );

  useEffect(() => {
    const deadline = readDeadline(promptId);
    const tick = () => {
      const left = Math.max(0, Math.ceil((deadline - Date.now()) / 1000));
      setSecondsLeft(left);
      if (left === 0) void handleTimeUp();
    };
    tick();
    const interval = window.setInterval(tick, 250);
    return () => window.clearInterval(interval);
  }, [promptId, handleTimeUp]);

  function shoot(option: RareOption) {
    unlockAudio();
    if (finishedRef.current || secondsLeft === 0) return;
    setError(null);
    shootingRef.current = true;
    startShooting(async () => {
      try {
        const reveal = await submitRarePick({ promptId, answerId: option.id });
        finishedRef.current = true;
        try {
          window.localStorage.removeItem(`rare-deadline:${promptId}`);
        } catch {
          // storage blocked
        }
        onAnswered(option, reveal);
      } catch (submitError) {
        shootingRef.current = false;
        setPhase({ kind: "idle" });
        setError(submitError instanceof Error ? submitError.message : "Something went wrong.");
      }
    });
  }

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    unlockAudio();
    if (isShooting || phase.kind === "checking" || finishedRef.current) return;

    if (phase.kind === "confirm") {
      shoot(phase.option);
      return;
    }

    const trimmed = query.trim();
    if (trimmed === "") return;

    setError(null);
    setPhase({ kind: "checking" });
    try {
      const params = new URLSearchParams({ promptId, q: trimmed });
      const response = await fetch(`/api/rare/resolve?${params}`);
      if (!response.ok) throw new Error("bad response");
      const data = (await response.json()) as {
        status: "exact" | "fuzzy" | "ambiguous" | "none";
        option?: RareOption;
        options?: RareOption[];
      };
      if (data.status === "exact" && data.option) {
        shoot(data.option);
      } else if (data.status === "fuzzy" && data.option) {
        setPhase({ kind: "confirm", option: data.option });
      } else if (data.status === "ambiguous" && data.options?.length) {
        setPhase({ kind: "choose", options: data.options });
      } else {
        setMisses((count) => count + 1);
        setPhase({ kind: "none" });
      }
    } catch {
      setPhase({ kind: "idle" });
      setError("Couldn't check that — try again. The clock is still running.");
    }
  }

  // Two taps, so a stray one can't throw the question away.
  function skip() {
    if (confirmSkip) void handleTimeUp(true);
    else setConfirmSkip(true);
  }

  const busy = isShooting || phase.kind === "checking";
  const urgent = secondsLeft <= 10;

  return (
    <form onSubmit={handleSubmit}>
      <div className="mb-4 flex items-center gap-3">
        <div className="flex flex-1 gap-[3px]" aria-hidden="true">
          {Array.from({ length: TIMER_BLOCKS }, (_, i) => (
            <span
              key={i}
              className={`h-4 flex-1 ${
                i < Math.ceil((secondsLeft / QUESTION_SECONDS) * TIMER_BLOCKS)
                  ? urgent
                    ? "bg-bk-bundesliga"
                    : "bg-cyan-400"
                  : "bg-bk-surface-elevated"
              }`}
            />
          ))}
        </div>
        <span
          className={`font-display w-8 text-right text-2xl font-bold tabular-nums ${
            urgent ? "text-bk-bundesliga" : "text-bk-text"
          }`}
          aria-label={`${secondsLeft} seconds left`}
        >
          {secondsLeft}
        </span>
      </div>

      <h2 className="font-display text-2xl leading-tight font-bold uppercase sm:text-3xl">
        {text}
      </h2>

      <div className={`mt-4 flex gap-3 ${misses > 0 && phase.kind === "none" ? "rare-shake" : ""}`}>
        <input
          type="text"
          value={query}
          autoFocus
          autoComplete="off"
          autoCorrect="off"
          spellCheck={false}
          onKeyDown={unlockAudio}
          onChange={(event) => {
            setQuery(event.target.value);
            setPhase({ kind: "idle" });
            setError(null);
          }}
          placeholder={kind === "PLAYER" ? "Type a player name…" : "Type your answer…"}
          className={`bk-input min-w-0 flex-1 px-3.5 py-3 text-base ${
            phase.kind === "none" ? "border-bk-bundesliga/60" : ""
          }`}
        />
        <button
          type="submit"
          disabled={busy || query.trim() === ""}
          className="font-display shrink-0 cursor-pointer bg-cyan-400 px-6 text-base font-bold tracking-wide text-slate-950 uppercase transition-opacity hover:opacity-90 disabled:opacity-40"
        >
          {isShooting || phase.kind === "checking" ? "…" : "Shoot"}
        </button>
      </div>

      {phase.kind === "confirm" && (
        <div className="border-bk-champion/35 bg-bk-champion/10 mt-3 flex items-center gap-2.5 rounded-lg border p-3 text-sm">
          {phase.option.crestUrl && (
            // eslint-disable-next-line @next/next/no-img-element -- external club crest
            <img
              src={phase.option.crestUrl}
              alt=""
              width={22}
              height={22}
              className="h-5.5 w-5.5 object-contain"
            />
          )}
          <span className="flex-1">
            Did you mean <span className="font-semibold">{phase.option.name}</span>
            {phase.option.teamName && (
              <span className="text-bk-text-secondary"> ({phase.option.teamName})</span>
            )}
            ? <span className="text-bk-text-secondary">Press Enter to shoot.</span>
          </span>
        </div>
      )}

      {phase.kind === "choose" && (
        <div className="mt-3">
          <p className="text-bk-text-secondary text-xs font-medium">Which one did you mean?</p>
          <ul className="border-bk-border-strong divide-bk-border bg-bk-bg mt-1.5 divide-y overflow-hidden rounded-lg border">
            {phase.options.map((option) => (
              <li key={option.id}>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => shoot(option)}
                  className="hover:bg-bk-surface-raised flex w-full cursor-pointer items-center gap-2.5 px-3 py-2.5 text-left text-sm transition-colors disabled:opacity-50"
                >
                  {option.crestUrl && (
                    // eslint-disable-next-line @next/next/no-img-element -- external club crest
                    <img
                      src={option.crestUrl}
                      alt=""
                      width={20}
                      height={20}
                      className="h-5 w-5 object-contain"
                    />
                  )}
                  <span className="flex-1 font-medium">{option.name}</span>
                  {option.teamName && (
                    <span className="text-bk-text-muted text-xs">{option.teamName}</span>
                  )}
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}

      {phase.kind === "none" && (
        <p className="border-bk-bundesliga/30 bg-bk-bundesliga/10 text-bk-bundesliga mt-3 rounded-lg border px-3 py-2 text-xs font-medium">
          Wide of the post — that doesn&apos;t fit. Check the spelling and rule, then try again.
        </p>
      )}
      {error && <p className="text-bk-bundesliga mt-3 text-xs font-medium">{error}</p>}

      <button
        type="button"
        onClick={skip}
        onBlur={() => setConfirmSkip(false)}
        disabled={isShooting}
        className="font-display border-bk-border-strong bg-bk-surface-elevated hover:bg-bk-surface-raised mt-3 cursor-pointer border px-4 py-2.5 text-sm font-bold tracking-wide uppercase disabled:opacity-40"
      >
        {confirmSkip ? "Tap again to skip — 0 points" : "I don't know · skip"}
      </button>
      <p className="text-bk-text-muted mt-3 text-xs">
        {misses > 0 ? `${misses} miss${misses === 1 ? "" : "es"} so far · ` : ""}
        Misses are free until the clock hits zero. Once shot, it&apos;s locked.
      </p>
    </form>
  );
}
