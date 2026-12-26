"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { resetMyRareDay, type RareReveal } from "@/lib/actions/rare-actions";
import { RarePromptCard, type RareOption } from "@/components/rare-prompt-card";
import { crowdCue, GoalScene, type SceneOutcome } from "@/components/goal-scene";
import { isMuted, playCrowd, setMuted } from "@/lib/rare/crowd-sound";
import { DownloadIcon, ShareIcon } from "@/components/icons";
import { MIN_PICKS_TO_SCORE, TIER_BLURBS, TIER_EMOJI, TIER_LABELS } from "@/lib/rare/scoring";

export interface GamePrompt {
  id: string;
  text: string;
  kind: "PLAYER" | "TEAM" | "TRIVIA";
  answered: { option: RareOption; reveal: RareReveal } | null;
  skipped: boolean;
}

type Entry = { option: RareOption; reveal: RareReveal } | "skipped" | null;

// Scoreboard segment colours, matching each goal's accent.
const TIER_COLORS = {
  LEGENDARY: "#eab308",
  DEEP_CUT: "#22c58b",
  RARE: "#60a5fa",
  COMMON: "#f59e0b",
  CROWD: "#94a3b8",
} as const;

function segmentColor(entry: Entry): string | undefined {
  if (entry === null) return undefined;
  if (entry === "skipped") return "#ef4444";
  return entry.reveal.tier ? TIER_COLORS[entry.reveal.tier] : "#e2e8f0";
}

function useCrowdNoise(outcome: SceneOutcome) {
  useEffect(() => {
    const { level, delaySeconds } = crowdCue(outcome);
    return playCrowd(level, delaySeconds);
  }, [outcome]);
}

function RevealPanel({ option, reveal }: { option: RareOption; reveal: RareReveal }) {
  useCrowdNoise(reveal.tier ?? "NONE");
  return (
    <div>
      <div className="rare-reveal-in">
        <GoalScene
          key={option.id}
          tier={reveal.tier}
          points={reveal.tier ? (reveal.points ?? undefined) : undefined}
        />
      </div>

      <div className="bg-bk-surface-raised border-bk-border mt-3.5 flex items-center justify-between gap-3 rounded-xl border px-3.5 py-2.5">
        <div className="flex min-w-0 items-center gap-2.5">
          {option.crestUrl && (
            // eslint-disable-next-line @next/next/no-img-element -- external club crest
            <img
              src={option.crestUrl}
              alt=""
              width={24}
              height={24}
              className="h-6 w-6 shrink-0 object-contain"
            />
          )}
          <div className="min-w-0">
            <p className="truncate text-sm font-semibold">{option.name}</p>
            {option.teamName && (
              <p className="text-bk-text-muted truncate text-[11px]">{option.teamName}</p>
            )}
          </div>
        </div>
        {reveal.tier && (
          <span className="font-display text-bk-champion shrink-0 text-xl font-bold tabular-nums">
            +{reveal.points}
          </span>
        )}
      </div>

      {reveal.tier ? (
        <div className="mt-3 text-center">
          <p className="font-display text-2xl font-bold tracking-wide uppercase">
            {TIER_EMOJI[reveal.tier]} {TIER_LABELS[reveal.tier]}
          </p>
          <p className="text-bk-text-secondary mt-0.5 text-sm">{TIER_BLURBS[reveal.tier]}</p>
          {!reveal.fixed && (
            <p className="text-bk-text-muted mt-1.5 text-xs">
              {reveal.same === 1
                ? "Unique pick so far"
                : `${reveal.same} of ${reveal.total} picked this so far`}{" "}
              · settles midnight UTC
            </p>
          )}
        </div>
      ) : (
        <div className="mt-3 text-center">
          <p className="text-bk-text-secondary text-xs">
            {reveal.total} {reveal.total === 1 ? "answer" : "answers"} so far — rarity unlocks at{" "}
            {MIN_PICKS_TO_SCORE}+ picks.
          </p>
        </div>
      )}
    </div>
  );
}

function TimeUpPanel({ gaveUp }: { gaveUp: boolean }) {
  useCrowdNoise("MISS");
  return (
    <div className="text-center">
      <div className="rare-reveal-in">
        <GoalScene tier="MISS" />
      </div>
      <p className="font-display text-bk-bundesliga mt-4 text-4xl font-bold uppercase">
        Sitter missed!
      </p>
      <p className="text-bk-text-secondary mt-1.5 text-sm italic">
        {gaveUp ? "You passed it up." : "Open goal, and you skied it. Clock ran out."} 0 points.
      </p>
    </div>
  );
}

function shareText(date: string, entries: Entry[]): string {
  const line = entries
    .map((entry) =>
      entry === null || entry === "skipped"
        ? entry === "skipped"
          ? "🟥"
          : "⬜"
        : entry.reveal.tier
          ? TIER_EMOJI[entry.reveal.tier]
          : "⚽",
    )
    .join("");
  const points = entries.reduce(
    (sum, entry) => sum + (entry && entry !== "skipped" ? (entry.reveal.points ?? 0) : 0),
    0,
  );
  return [
    `Funtasy League · Worldie ${date}`,
    line,
    points > 0 ? `${points} pts so far` : "Rarity reveals after midnight UTC",
    "Think you can find rarer answers?",
  ].join("\n");
}

function Stat({ label, value }: { label: string; value: number }) {
  return (
    <div className="w-20 shrink-0 py-2">
      <p className="text-bk-text-muted text-[10px] font-bold tracking-widest uppercase">{label}</p>
      <p className="font-display text-2xl font-bold tabular-nums">{value}</p>
    </div>
  );
}

export function RareGame({
  date,
  isAdmin,
  prompts,
  yesterdayHref,
}: {
  date: string;
  /** Shows the replay button; the server re-checks before doing anything. */
  isAdmin: boolean;
  prompts: GamePrompt[];
  yesterdayHref: string;
}) {
  const [answers, setAnswers] = useState<Entry[]>(() =>
    prompts.map((prompt) => (prompt.skipped ? "skipped" : prompt.answered)),
  );
  const firstOpen = answers.findIndex((answer) => answer === null);
  const [index, setIndex] = useState(firstOpen === -1 ? prompts.length : firstOpen);
  const [revealing, setRevealing] = useState(false);
  const [gaveUp, setGaveUp] = useState(false);
  const [shareNote, setShareNote] = useState<string | null>(null);
  const [soundOff, setSoundOff] = useState(false);

  // Read after mount so server and browser render the same first frame.
  useEffect(() => {
    const id = window.setTimeout(() => setSoundOff(isMuted()), 0);
    return () => window.clearTimeout(id);
  }, []);

  const scored = answers.filter((entry) => entry !== null && entry !== "skipped");
  const goals = scored.length;
  const score = scored.reduce((sum, entry) => sum + (entry.reveal.points ?? 0), 0);

  function toggleSound() {
    setMuted(!soundOff);
    setSoundOff(!soundOff);
  }

  const done = index >= prompts.length;
  const prompt = prompts[index];
  const answer = answers[index];

  function handleAnswered(option: RareOption, reveal: RareReveal) {
    setAnswers((current) => current.map((entry, i) => (i === index ? { option, reveal } : entry)));
    setRevealing(true);
  }

  function handleTimeUp(passed: boolean) {
    setGaveUp(passed);
    setAnswers((current) => current.map((entry, i) => (i === index ? "skipped" : entry)));
    setRevealing(true);
  }

  function next() {
    setRevealing(false);
    setIndex((current) => {
      let nextIndex = current + 1;
      while (nextIndex < prompts.length && answers[nextIndex] !== null) nextIndex += 1;
      return nextIndex;
    });
  }

  async function replay() {
    await resetMyRareDay();
    for (const p of prompts) window.localStorage.removeItem(`rare-deadline:${p.id}`);
    window.location.reload();
  }

  async function share() {
    const text = shareText(date, answers);
    const url = `${window.location.origin}/rare`;
    try {
      if (navigator.share) {
        await navigator.share({ text, url });
        return;
      }
      await navigator.clipboard.writeText(`${text}\n${url}`);
      setShareNote("Copied — paste it anywhere.");
    } catch {
      // share sheet dismissed, or clipboard blocked
    }
  }

  return (
    <div>
      <div className="bk-panel flex items-stretch overflow-hidden text-center">
        <Stat label="Goals" value={goals} />
        <div className="border-bk-border flex flex-1 flex-col justify-center border-x px-3 py-2">
          <p className="font-display text-sm font-bold tracking-widest uppercase">
            {done ? "Full time" : `Prompt ${index + 1} of ${prompts.length}`}
          </p>
          <div className="mt-1.5 flex gap-1" aria-label="Progress">
            {prompts.map((p, i) => (
              <span
                key={p.id}
                className={`h-2 flex-1 rounded-sm transition-colors ${
                  i === index && !done && answers[i] === null
                    ? "bg-bk-text animate-pulse"
                    : "bg-bk-surface-elevated"
                }`}
                style={{ backgroundColor: segmentColor(answers[i]) }}
              />
            ))}
          </div>
        </div>
        <Stat label="Score" value={score} />
      </div>
      <div className="mt-2 flex items-center justify-between px-1 text-[11px] font-bold tracking-widest uppercase">
        <button
          type="button"
          onClick={toggleSound}
          aria-pressed={!soundOff}
          className="text-bk-text-muted hover:text-bk-text cursor-pointer uppercase"
        >
          {soundOff ? "🔇 Sound off" : "🔊 Sound on"}
        </button>
        <Link href={yesterdayHref} className="text-bk-text-muted hover:text-bk-text underline">
          Yesterday&apos;s results
        </Link>
      </div>

      <div className="bk-panel relative mt-3 overflow-hidden p-5 shadow-2xl shadow-black/40 sm:p-6">
        {done ? (
          <div>
            <h2 className="font-display text-3xl font-bold uppercase">Full time</h2>
            <p className="text-bk-text-secondary mt-1 text-sm">
              Final rarity and points settle after midnight UTC.
            </p>
            <ul className="border-bk-border divide-bk-border mt-4 divide-y overflow-hidden rounded-xl border">
              {prompts.map((p, i) => {
                const entry = answers[i];
                const tier = entry && entry !== "skipped" ? entry.reveal.tier : null;
                return (
                  <li key={p.id} className="bg-bk-surface-raised px-3.5 py-2.5 text-sm">
                    <span className="text-bk-text-muted block text-[11px]">{p.text}</span>
                    <span className="mt-0.5 flex items-center justify-between gap-2">
                      <span
                        className={`font-semibold ${
                          entry === "skipped" ? "text-bk-bundesliga" : "text-bk-text"
                        }`}
                      >
                        {entry === "skipped" ? "Skipped" : (entry?.option.name ?? "—")}
                      </span>
                      {tier && (
                        <span className="bg-bk-surface-elevated text-bk-text-secondary rounded-md px-2 py-0.5 text-[11px] font-medium">
                          {TIER_EMOJI[tier]} {TIER_LABELS[tier]}
                        </span>
                      )}
                    </span>
                  </li>
                );
              })}
            </ul>

            <div className="mt-5 grid grid-cols-2 gap-3">
              <button
                type="button"
                onClick={share}
                className="font-display bg-bk-text text-bk-bg inline-flex cursor-pointer items-center justify-center gap-1.5 rounded-xl px-4 py-3 text-sm font-bold tracking-wide uppercase transition-opacity hover:opacity-90"
              >
                <ShareIcon className="h-4 w-4" />
                Share result
              </button>
              <a
                href="/rare/card"
                download="funtasy-worldie.png"
                className="font-display border-bk-border-strong bg-bk-surface-elevated hover:bg-bk-surface-raised inline-flex items-center justify-center gap-1.5 rounded-xl border px-4 py-3 text-center text-sm font-bold tracking-wide uppercase transition-colors"
              >
                <DownloadIcon className="h-4 w-4" />
                Story card
              </a>
            </div>
            {shareNote && (
              <p className="text-bk-serie-a mt-2.5 text-center text-xs font-medium">{shareNote}</p>
            )}
          </div>
        ) : revealing && answer ? (
          <div>
            <h2 className="font-display text-xl leading-tight font-bold">{prompt.text}</h2>
            <div className="mt-4">
              {answer === "skipped" ? (
                <TimeUpPanel gaveUp={gaveUp} />
              ) : (
                <RevealPanel option={answer.option} reveal={answer.reveal} />
              )}
            </div>
            <button
              type="button"
              onClick={next}
              className="font-display bg-bk-text text-bk-bg mt-5 w-full cursor-pointer rounded-xl px-5 py-3 text-sm font-bold tracking-wide uppercase transition-opacity hover:opacity-90"
            >
              {index + 1 >= prompts.length ? "See full time →" : "Next question →"}
            </button>
          </div>
        ) : (
          <RarePromptCard
            key={prompt.id}
            promptId={prompt.id}
            text={prompt.text}
            kind={prompt.kind}
            onAnswered={handleAnswered}
            onTimeUp={handleTimeUp}
          />
        )}
      </div>

      {isAdmin && (
        <button
          type="button"
          onClick={replay}
          className="text-bk-text-muted hover:text-bk-text mt-3 w-full cursor-pointer text-center text-xs underline"
        >
          Admin: reset my day and play again
        </button>
      )}
    </div>
  );
}
