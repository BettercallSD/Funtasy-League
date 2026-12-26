import { prisma } from "@/lib/prisma";
import type { Prisma } from "@/lib/generated/prisma/client";
import {
  buildPlayerWhere,
  buildTeamWhere,
  playerFilterSchema,
  teamFilterSchema,
} from "@/lib/rare/filters";
import { generateDailyPrompts, type GeneratedPrompt } from "@/lib/rare/generator";
import { pickKey, scorePrompt } from "@/lib/rare/scoring";
import { getTrivia } from "@/lib/rare/trivia";

/** The game day is the UTC calendar day, as "YYYY-MM-DD". */
export function utcDay(now: Date = new Date()): string {
  return now.toISOString().slice(0, 10);
}

export function shiftDay(date: string, days: number): string {
  const d = new Date(`${date}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return utcDay(d);
}

export function isValidDay(value: string): boolean {
  return /^\d{4}-\d{2}-\d{2}$/.test(value) && !Number.isNaN(Date.parse(`${value}T00:00:00Z`));
}

async function countAnswers(prompt: GeneratedPrompt): Promise<number> {
  if (prompt.kind === "TRIVIA") return getTrivia(prompt.filter)?.answers.length ?? 0;
  return prompt.kind === "PLAYER"
    ? prisma.player.count({ where: buildPlayerWhere(prompt.filter) })
    : prisma.team.count({ where: buildTeamWhere(prompt.filter) });
}

// Creates the day's prompts the first time anyone asks for them. Safe to
// race: unique(date, slot) + skipDuplicates means the first writer wins.
export async function ensureDailyPrompts(date: string) {
  const existing = await prisma.rarePrompt.count({ where: { date } });
  if (existing === 0) {
    const generated = await generateDailyPrompts(date, countAnswers);
    if (generated.length > 0) {
      await prisma.rarePrompt.createMany({
        data: generated.map((prompt, index) => ({
          date,
          slot: index + 1,
          text: prompt.text,
          kind: prompt.kind,
          filter: prompt.filter as unknown as Prisma.InputJsonValue,
        })),
        skipDuplicates: true,
      });
    }
  }
  return prisma.rarePrompt.findMany({ where: { date }, orderBy: { slot: "asc" } });
}

/** Whether `answerId` is a valid answer to this prompt right now. */
export async function isValidAnswer(
  prompt: { kind: "PLAYER" | "TEAM" | "TRIVIA"; filter: unknown },
  answerId: string,
): Promise<boolean> {
  if (prompt.kind === "TRIVIA") {
    return getTrivia(prompt.filter)?.answers.some((answer) => answer.id === answerId) ?? false;
  }
  if (prompt.kind === "PLAYER") {
    const filter = playerFilterSchema.parse(prompt.filter);
    return (
      (await prisma.player.count({
        where: { AND: [buildPlayerWhere(filter), { id: answerId }] },
      })) === 1
    );
  }
  const filter = teamFilterSchema.parse(prompt.filter);
  return (
    (await prisma.team.count({ where: { AND: [buildTeamWhere(filter), { id: answerId }] } })) === 1
  );
}

// Computes tiers/points for a finished day. Idempotent — runs only for
// prompts not yet scored, and only once the day is over.
export async function ensureScored(date: string): Promise<void> {
  if (date >= utcDay()) return;

  const prompts = await prisma.rarePrompt.findMany({
    where: { date, scoredAt: null },
    include: { picks: true },
  });

  for (const prompt of prompts) {
    // Hand-set scores were saved with the pick — the crowd doesn't override them.
    if (prompt.picks.some((pick) => pick.points !== null)) {
      await prisma.rarePrompt.update({ where: { id: prompt.id }, data: { scoredAt: new Date() } });
      continue;
    }
    const scores = scorePrompt(
      // A pick holding no answer is a timed-out skip — never scored.
      prompt.picks.flatMap((pick) => {
        const answerKey = pickKey(pick);
        return answerKey ? [{ id: pick.id, answerKey }] : [];
      }),
    );
    if (scores) {
      for (const [pickId, { tier, points }] of scores) {
        await prisma.rarePick.update({ where: { id: pickId }, data: { tier, points } });
      }
    }
    await prisma.rarePrompt.update({ where: { id: prompt.id }, data: { scoredAt: new Date() } });
  }
}
