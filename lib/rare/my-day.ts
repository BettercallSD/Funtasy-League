import { prisma } from "@/lib/prisma";
import { ensureDailyPrompts } from "@/lib/rare/daily";
import {
  MIN_PICKS_TO_SCORE,
  pickKey,
  TIER_POINTS,
  tierForShare,
  type RarityTierName,
} from "@/lib/rare/scoring";
import { getTrivia } from "@/lib/rare/trivia";

export interface DayOption {
  id: string;
  name: string;
  teamName: string | null;
  crestUrl: string | null;
}

export interface DayReveal {
  total: number;
  same: number;
  tier: RarityTierName | null;
  points: number | null;
  fixed: boolean;
}

export interface MyDayPrompt {
  id: string;
  text: string;
  kind: "PLAYER" | "TEAM" | "TRIVIA";
  answered: { option: DayOption; reveal: DayReveal } | null;
  /** The clock ran out before an answer was shot. */
  skipped: boolean;
}

// A signed-in user's view of one day: each prompt, their answer (if any),
// and how rare it looks so far. Shared by the play page and the story card.
export async function getMyDay(userId: string, date: string): Promise<MyDayPrompt[]> {
  const prompts = await ensureDailyPrompts(date);
  const promptIds = prompts.map((prompt) => prompt.id);

  const [myPicks, answerCounts] = await Promise.all([
    prisma.rarePick.findMany({
      where: { userId, promptId: { in: promptIds } },
      include: { player: { include: { currentTeam: true } }, team: true },
    }),
    prisma.rarePick.groupBy({
      by: ["promptId", "playerId", "teamId", "answerKey"],
      where: { promptId: { in: promptIds } },
      _count: { _all: true },
    }),
  ]);
  const pickByPrompt = new Map(myPicks.map((pick) => [pick.promptId, pick]));

  return prompts.map((prompt) => {
    const pick = pickByPrompt.get(prompt.id);
    let answered: MyDayPrompt["answered"] = null;
    const skipped = pick !== undefined && pickKey(pick) === null;

    if (pick) {
      const trivia = getTrivia(prompt.filter)?.answers.find((a) => a.id === pick.answerKey);
      const option: DayOption | null = trivia
        ? { id: trivia.id, name: trivia.name, teamName: null, crestUrl: null }
        : pick.player
          ? {
              id: pick.player.id,
              name: pick.player.name,
              teamName: pick.player.currentTeam?.name ?? null,
              crestUrl: pick.player.currentTeam?.crestUrl ?? null,
            }
          : pick.team
            ? {
                id: pick.team.id,
                name: pick.team.name,
                teamName: null,
                crestUrl: pick.team.crestUrl,
              }
            : null;

      if (option) {
        const forPrompt = answerCounts.filter(
          (row) => row.promptId === prompt.id && pickKey(row) !== null,
        );
        const total = forPrompt.reduce((sum, row) => sum + row._count._all, 0);
        const same = forPrompt.find((row) => pickKey(row) === pickKey(pick))?._count._all ?? 1;
        const crowdTier = total >= MIN_PICKS_TO_SCORE ? tierForShare(same, total) : null;
        const fixed = pick.points !== null;
        const tier = fixed ? pick.tier : crowdTier;
        const points = fixed ? pick.points : tier ? TIER_POINTS[tier] : null;
        answered = { option, reveal: { total, same, tier, points, fixed } };
      }
    }

    return { id: prompt.id, text: prompt.text, kind: prompt.kind, answered, skipped };
  });
}
