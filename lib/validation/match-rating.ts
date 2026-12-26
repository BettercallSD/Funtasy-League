import { z } from "zod";

const ratingSchema = z.object({
  playerId: z.string().min(1).optional(),
  coachId: z.string().min(1).optional(),
  role: z.enum(["STARTER", "SUBSTITUTE", "MANAGER"]),
  score: z.number().int().min(1, "Scores run 1–10").max(10, "Scores run 1–10"),
});

export const submitMatchRatingsSchema = z.object({
  matchId: z.string().min(1),
  // Empty array is allowed: it clears the user's earlier ratings for the match.
  ratings: z.array(ratingSchema).max(60, "Too many ratings in one go"),
});
