"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { auth } from "@/lib/auth";
import { requireAdmin } from "@/lib/require-admin";
import { prisma } from "@/lib/prisma";
import { parseOrThrow } from "@/lib/parse-or-throw";
import { checkRateLimit } from "@/lib/rate-limit";
import { isValidAnswer, utcDay } from "@/lib/rare/daily";
import {
  MIN_PICKS_TO_SCORE,
  TIER_POINTS,
  tierForPoints,
  tierForShare,
  type RarityTierName,
} from "@/lib/rare/scoring";
import { fixedPoints } from "@/lib/rare/fixed-points";
import { buildPlayerWhere, playerFilterSchema } from "@/lib/rare/filters";

// Rarity "so far" — final points settle after the day ends, since later
// answers change how rare an earlier one turns out to be.
export interface RareReveal {
  total: number;
  same: number;
  tier: RarityTierName | null;
  points: number | null;
  /** True when the score is hand-set and final the moment you shoot. */
  fixed: boolean;
}

const submitRarePickSchema = z.object({
  promptId: z.string().min(1),
  answerId: z.string().min(1),
});

// One answer per prompt per user, and it can't be changed afterwards — so
// nobody can peek at the crowd and fish for a rarer answer.
export async function submitRarePick(input: unknown): Promise<RareReveal> {
  const session = await auth();
  if (!session?.user?.id) {
    throw new Error("You must be signed in to play.");
  }
  const userId = session.user.id;

  const values = parseOrThrow(submitRarePickSchema, input);

  const allowed = await checkRateLimit(`rare-pick:${userId}`, 60, 60 * 60 * 1000);
  if (!allowed) {
    throw new Error("Slow down — too many picks in a short time.");
  }

  const prompt = await prisma.rarePrompt.findUnique({ where: { id: values.promptId } });
  if (!prompt) throw new Error("Prompt not found.");
  if (prompt.date !== utcDay()) throw new Error("That prompt is no longer open.");

  const already = await prisma.rarePick.findUnique({
    where: { promptId_userId: { promptId: prompt.id, userId } },
  });
  if (already) throw new Error("You've already answered this one — picks can't be changed.");

  if (!(await isValidAnswer(prompt, values.answerId))) {
    throw new Error("That answer doesn't fit this prompt.");
  }

  const player =
    prompt.kind === "PLAYER"
      ? await prisma.player.findUnique({ where: { id: values.answerId }, select: { name: true } })
      : null;
  // Squad answers are ranked against everyone else who would have been valid.
  const pool =
    prompt.kind === "PLAYER"
      ? await prisma.player.findMany({
          where: buildPlayerWhere(playerFilterSchema.parse(prompt.filter)),
          select: { name: true },
        })
      : [];
  const fixed = fixedPoints(
    prompt,
    { id: values.answerId, name: player?.name ?? "" },
    pool.map((p) => p.name),
  );

  try {
    await prisma.rarePick.create({
      data: {
        promptId: prompt.id,
        userId,
        points: fixed,
        tier: fixed === null ? null : tierForPoints(fixed),
        playerId: prompt.kind === "PLAYER" ? values.answerId : null,
        teamId: prompt.kind === "TEAM" ? values.answerId : null,
        answerKey: prompt.kind === "TRIVIA" ? values.answerId : null,
      },
    });
  } catch (error) {
    if (error && typeof error === "object" && "code" in error && error.code === "P2002") {
      throw new Error("You've already answered this one — picks can't be changed.");
    }
    throw error;
  }

  const answerWhere =
    prompt.kind === "PLAYER"
      ? { playerId: values.answerId }
      : prompt.kind === "TEAM"
        ? { teamId: values.answerId }
        : { answerKey: values.answerId };
  const [total, same] = await Promise.all([
    prisma.rarePick.count({
      where: {
        promptId: prompt.id,
        OR: [{ playerId: { not: null } }, { teamId: { not: null } }, { answerKey: { not: null } }],
      },
    }),
    prisma.rarePick.count({ where: { promptId: prompt.id, ...answerWhere } }),
  ]);

  revalidatePath("/rare");
  if (fixed !== null) {
    return { total, same, tier: tierForPoints(fixed), points: fixed, fixed: true };
  }
  const tier = total >= MIN_PICKS_TO_SCORE ? tierForShare(same, total) : null;
  return { total, same, tier, points: tier ? TIER_POINTS[tier] : null, fixed: false };
}

const skipRarePickSchema = z.object({ promptId: z.string().min(1) });

// The clock ran out. Recorded as a pick with no answer so a reload can't
// hand the player a fresh timer; scoring and counts ignore it.
export async function skipRarePick(input: unknown): Promise<void> {
  const session = await auth();
  if (!session?.user?.id) {
    throw new Error("You must be signed in to play.");
  }
  const userId = session.user.id;

  const values = parseOrThrow(skipRarePickSchema, input);

  const allowed = await checkRateLimit(`rare-pick:${userId}`, 60, 60 * 60 * 1000);
  if (!allowed) {
    throw new Error("Slow down — too many picks in a short time.");
  }

  const prompt = await prisma.rarePrompt.findUnique({ where: { id: values.promptId } });
  if (!prompt) throw new Error("Prompt not found.");
  if (prompt.date !== utcDay()) throw new Error("That prompt is no longer open.");

  try {
    await prisma.rarePick.create({ data: { promptId: prompt.id, userId } });
  } catch (error) {
    // Already answered (or already skipped) — nothing to record.
    if (error && typeof error === "object" && "code" in error && error.code === "P2002") return;
    throw error;
  }
  revalidatePath("/rare");
}

// Admin only, for testing: wipes the admin's own picks for today so the day
// can be played again. The questions are rebuilt too, unless someone else has
// already answered them.
export async function resetMyRareDay(): Promise<void> {
  const admin = await requireAdmin();

  const date = utcDay();
  await prisma.rarePick.deleteMany({ where: { userId: admin.id, prompt: { date } } });
  if ((await prisma.rarePick.count({ where: { prompt: { date } } })) === 0) {
    await prisma.rarePrompt.deleteMany({ where: { date } });
  }
  revalidatePath("/rare");
}
