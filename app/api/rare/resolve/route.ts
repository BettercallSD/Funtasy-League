import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import {
  buildPlayerWhere,
  buildTeamWhere,
  playerFilterSchema,
  teamFilterSchema,
} from "@/lib/rare/filters";
import { utcDay } from "@/lib/rare/daily";
import { getTrivia } from "@/lib/rare/trivia";
import {
  normalizeForMatch,
  normalizeTeamForMatch,
  resolveAnswer,
  type AnswerCandidate,
} from "@/lib/rare/match-answer";

const querySchema = z.object({
  promptId: z.string().min(1),
  q: z.string().trim().min(1).max(80),
});

interface Option {
  id: string;
  name: string;
  teamName: string | null;
  crestUrl: string | null;
}

// Turns what the player typed into one of the prompt's valid answers —
// correcting small typos. Never reveals the list of valid answers: it only
// ever returns the best match (or a few when the text is ambiguous).
export async function GET(request: NextRequest) {
  const session = await auth();
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Sign in to play" }, { status: 401 });
  }

  const { searchParams } = new URL(request.url);
  const parsed = querySchema.safeParse({
    promptId: searchParams.get("promptId") ?? undefined,
    q: searchParams.get("q") ?? undefined,
  });
  if (!parsed.success) {
    return NextResponse.json({ status: "none" });
  }

  const prompt = await prisma.rarePrompt.findUnique({ where: { id: parsed.data.promptId } });
  if (!prompt || prompt.date !== utcDay()) {
    return NextResponse.json({ status: "none" });
  }

  const optionById = new Map<string, Option>();
  const candidates: AnswerCandidate[] = [];
  let normalizedQuery: string;

  if (prompt.kind === "PLAYER") {
    const players = await prisma.player.findMany({
      where: buildPlayerWhere(playerFilterSchema.parse(prompt.filter)),
      select: { id: true, name: true, currentTeam: { select: { name: true, crestUrl: true } } },
    });
    for (const player of players) {
      candidates.push({ id: player.id, normalized: normalizeForMatch(player.name) });
      optionById.set(player.id, {
        id: player.id,
        name: player.name,
        teamName: player.currentTeam?.name ?? null,
        crestUrl: player.currentTeam?.crestUrl ?? null,
      });
    }
    normalizedQuery = normalizeForMatch(parsed.data.q);
  } else if (prompt.kind === "TRIVIA") {
    for (const answer of getTrivia(prompt.filter)?.answers ?? []) {
      for (const label of [answer.name, ...(answer.aliases ?? [])]) {
        candidates.push({ id: answer.id, normalized: normalizeForMatch(label) });
      }
      optionById.set(answer.id, {
        id: answer.id,
        name: answer.name,
        teamName: null,
        crestUrl: null,
      });
    }
    normalizedQuery = normalizeForMatch(parsed.data.q);
  } else {
    const teams = await prisma.team.findMany({
      where: buildTeamWhere(teamFilterSchema.parse(prompt.filter)),
      select: { id: true, name: true, crestUrl: true },
    });
    for (const team of teams) {
      candidates.push({ id: team.id, normalized: normalizeTeamForMatch(team.name) });
      optionById.set(team.id, {
        id: team.id,
        name: team.name,
        teamName: null,
        crestUrl: team.crestUrl,
      });
    }
    normalizedQuery = normalizeTeamForMatch(parsed.data.q);
  }

  const resolution = resolveAnswer(normalizedQuery, candidates);
  if (resolution.status === "none") return NextResponse.json({ status: "none" });
  if (resolution.status === "ambiguous") {
    return NextResponse.json({
      status: "ambiguous",
      options: resolution.ids.map((id) => optionById.get(id)).filter(Boolean),
    });
  }
  return NextResponse.json({ status: resolution.status, option: optionById.get(resolution.id) });
}
