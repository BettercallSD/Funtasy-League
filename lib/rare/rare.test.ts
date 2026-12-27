import { describe, expect, it } from "vitest";
import { MIN_PICKS_TO_SCORE, scorePrompt, tierForShare, puzzleNumber } from "./scoring";
import { buildPlayerWhere } from "./filters";
import { fixedPoints } from "./fixed-points";
import { tierForPoints } from "./scoring";
import { generateDailyPrompts, PROMPTS_PER_DAY, seedFromDate } from "./generator";

describe("puzzleNumber", () => {
  it("counts up one a day from launch", () => {
    expect(puzzleNumber("2026-12-26")).toBe(1);
    expect(puzzleNumber("2026-12-27")).toBe(2);
    expect(puzzleNumber("2027-01-01")).toBe(7);
  });
});

describe("tierForShare", () => {
  it("rates a lone pick legendary and crowds as common", () => {
    expect(tierForShare(1, 40)).toBe("LEGENDARY");
    expect(tierForShare(2, 100)).toBe("DEEP_CUT"); // 2%
    expect(tierForShare(10, 100)).toBe("RARE"); // 10%
    expect(tierForShare(30, 100)).toBe("COMMON");
    expect(tierForShare(60, 100)).toBe("CROWD");
  });
});

describe("scorePrompt", () => {
  it("won't score a prompt without enough picks", () => {
    const few = Array.from({ length: MIN_PICKS_TO_SCORE - 1 }, (_, i) => ({
      id: `${i}`,
      answerKey: "p:a",
    }));
    expect(scorePrompt(few)).toBeNull();
  });
  it("scores by how many gave the same answer", () => {
    const picks = [
      ...Array.from({ length: 8 }, (_, i) => ({ id: `a${i}`, answerKey: "p:common" })),
      { id: "x", answerKey: "p:unique" },
      { id: "y", answerKey: "p:other" },
      { id: "z", answerKey: "p:other" },
    ];
    const result = scorePrompt(picks)!;
    expect(result.get("x")).toEqual({ tier: "LEGENDARY", points: 100 });
    expect(result.get("a0")?.tier).toBe("CROWD");
    expect(result.get("y")?.tier).toBe("COMMON");
  });
});

describe("buildPlayerWhere", () => {
  const now = new Date("2026-12-25T12:00:00Z");
  it("turns ages into birth-date bounds", () => {
    const where = buildPlayerWhere({ minAge: 33, maxAge: 40 }, now);
    const dob = where.dateOfBirth as { lte: Date; gt: Date };
    expect(dob.lte.toISOString().slice(0, 10)).toBe("1993-12-25");
    expect(dob.gt.toISOString().slice(0, 10)).toBe("1985-12-25");
  });
  it("handles born-year and letter filters", () => {
    const where = buildPlayerWhere({ bornYear: 2003, startsWith: "m" }, now);
    expect((where.dateOfBirth as { gte: Date }).gte.toISOString().slice(0, 4)).toBe("2003");
    expect(where.OR).toEqual([
      { normalizedName: { startsWith: "m" } },
      { normalizedName: { contains: " m" } },
    ]);
  });
});

describe("generateDailyPrompts", () => {
  it("is deterministic for a date and yields seven distinct prompts", async () => {
    const countAll = async () => 50;
    const a = await generateDailyPrompts("2026-12-25", countAll);
    const b = await generateDailyPrompts("2026-12-25", countAll);
    expect(a).toEqual(b);
    expect(a).toHaveLength(PROMPTS_PER_DAY);
    expect(new Set(a.map((p) => p.text)).size).toBe(PROMPTS_PER_DAY);
    expect(seedFromDate("2026-12-25")).not.toBe(seedFromDate("2026-12-26"));
  });
  it("skips prompts with too few valid answers", async () => {
    const result = await generateDailyPrompts("2026-12-25", async () => 0);
    // Only the hand-written history questions survive.
    expect(result).toHaveLength(4);
    expect(result.every((prompt) => prompt.kind === "TRIVIA")).toBe(true);
  });
});

describe("fixedPoints", () => {
  const trivia = (triviaId: string) => ({ kind: "TRIVIA" as const, filter: { triviaId } });
  const score = (triviaId: string, id: string) => fixedPoints(trivia(triviaId), { id, name: "" });

  it("pays little for the obvious and a lot for the obscure", () => {
    expect(score("ballon-2000-2025", "lionel-messi")).toBe(20);
    expect(score("ballon-2000-2025", "cristiano-ronaldo")).toBe(22);
    expect(score("mci-qpr-2012", "jamie-mackie")).toBe(100);
    expect(score("mci-qpr-2012", "djibril-cisse")).toBe(100);
    expect(score("mci-qpr-2012", "pablo-zabaleta")).toBe(65);
    expect(tierForPoints(22)).toBe("CROWD");
  });

  it("ranks squad answers by how well known they are", () => {
    const prompt = { kind: "PLAYER" as const, filter: { teamName: "Lyon" } };
    const pool = ["Star", "Known", "Squad", "Bench", "Youth"];
    const views = { star: 900, known: 500, squad: 200, bench: 50, youth: 1 };
    const score = (name: string) => fixedPoints(prompt, { id: name, name }, pool, views);
    expect(score("Star")).toBe(20);
    expect(score("Youth")).toBe(100);
    expect(score("Known")!).toBeLessThan(score("Bench")!);
  });
});
