"use server";

import { revalidatePath } from "next/cache";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { parseOrThrow } from "@/lib/parse-or-throw";
import { checkRateLimit } from "@/lib/rate-limit";
import { submitMatchRatingsSchema } from "@/lib/validation/match-rating";
import { getRatingWindow, validateSubmission } from "@/lib/match-ratings";

// Replaces the signed-in user's ratings for one match with exactly what's
// submitted — so editing, un-rating someone, or clearing everything all go
// through the same path, and a rating can never be double-counted.
export async function submitMatchRatings(input: unknown) {
  const session = await auth();
  if (!session?.user?.id) {
    throw new Error("You must be signed in to rate a match.");
  }
  const userId = session.user.id;

  const values = parseOrThrow(submitMatchRatingsSchema, input);

  const allowed = await checkRateLimit(`match-rating:${userId}`, 30, 60 * 60 * 1000);
  if (!allowed) {
    throw new Error("Too many rating submissions — try again in a bit.");
  }

  const match = await prisma.match.findUnique({
    where: { id: values.matchId },
    include: {
      season: { include: { league: true } },
      homeTeam: { include: { coach: true, players: { select: { id: true } } } },
      awayTeam: { include: { coach: true, players: { select: { id: true } } } },
    },
  });
  if (!match) throw new Error("Match not found.");

  const window = getRatingWindow(match);
  if (window === "not-finished") throw new Error("Ratings open once the match is finished.");
  if (window === "closed") throw new Error("The rating window for this match has closed.");

  const teamOfPlayer = new Map<string, string>();
  for (const team of [match.homeTeam, match.awayTeam]) {
    for (const player of team.players) teamOfPlayer.set(player.id, team.id);
  }
  const coachTeam = new Map<string, string>();
  for (const team of [match.homeTeam, match.awayTeam]) {
    if (team.coach) coachTeam.set(team.coach.id, team.id);
  }

  const problem = validateSubmission(values.ratings, teamOfPlayer, coachTeam);
  if (problem) throw new Error(problem);

  await prisma.$transaction([
    prisma.matchRating.deleteMany({ where: { matchId: match.id, userId } }),
    prisma.matchRating.createMany({
      data: values.ratings.map((rating) => ({
        matchId: match.id,
        userId,
        playerId: rating.playerId ?? null,
        coachId: rating.coachId ?? null,
        role: rating.role,
        score: rating.score,
      })),
    }),
  ]);

  revalidatePath(`/matches/${match.id}`);
}
