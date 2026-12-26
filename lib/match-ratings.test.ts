import { describe, expect, it } from "vitest";
import {
  getRatingWindow,
  summarizeRatings,
  validateSubmission,
  RATING_WINDOW_HOURS,
} from "./match-ratings";

const kickoff = new Date("2026-12-10T20:00:00Z");

describe("getRatingWindow", () => {
  it("is not-finished until the match is FINISHED", () => {
    expect(getRatingWindow({ status: "LIVE", kickoffAt: kickoff }, kickoff)).toBe("not-finished");
  });
  it("is open inside the window and closed after", () => {
    const inside = new Date(kickoff.getTime() + (RATING_WINDOW_HOURS - 1) * 3600_000);
    const after = new Date(kickoff.getTime() + (RATING_WINDOW_HOURS + 1) * 3600_000);
    expect(getRatingWindow({ status: "FINISHED", kickoffAt: kickoff }, inside)).toBe("open");
    expect(getRatingWindow({ status: "FINISHED", kickoffAt: kickoff }, after)).toBe("closed");
  });
});

describe("summarizeRatings", () => {
  it("averages to one decimal and takes the majority role", () => {
    const rows = [
      { playerId: "a", coachId: null, role: "SUBSTITUTE" as const, score: 7 },
      { playerId: "a", coachId: null, role: "SUBSTITUTE" as const, score: 8 },
      { playerId: "a", coachId: null, role: "STARTER" as const, score: 6 },
      { playerId: null, coachId: "c", role: "MANAGER" as const, score: 9 },
    ];
    const result = summarizeRatings(rows);
    expect(result.get("p:a")).toMatchObject({ votes: 3, average: 7, role: "SUBSTITUTE" });
    expect(result.get("c:c")).toMatchObject({ votes: 1, average: 9, role: "MANAGER" });
  });
});

describe("validateSubmission", () => {
  const players = new Map([
    ["p1", "t1"],
    ["p2", "t1"],
    ["p3", "t2"],
  ]);
  const coaches = new Map([["c1", "t1"]]);

  it("accepts a valid mix", () => {
    expect(
      validateSubmission(
        [
          { playerId: "p1", role: "STARTER", score: 7 },
          { playerId: "p3", role: "SUBSTITUTE", score: 6 },
          { coachId: "c1", role: "MANAGER", score: 8 },
        ],
        players,
        coaches,
      ),
    ).toBeNull();
  });
  it("rejects strangers, duplicates and wrong roles", () => {
    expect(
      validateSubmission([{ playerId: "zzz", role: "STARTER", score: 5 }], players, coaches),
    ).toMatch(/squads/);
    expect(
      validateSubmission(
        [
          { playerId: "p1", role: "STARTER", score: 5 },
          { playerId: "p1", role: "SUBSTITUTE", score: 5 },
        ],
        players,
        coaches,
      ),
    ).toMatch(/twice/);
    expect(
      validateSubmission([{ coachId: "c1", role: "STARTER", score: 5 }], players, coaches),
    ).toMatch(/manager/);
    expect(
      validateSubmission([{ playerId: "p1", role: "MANAGER", score: 5 }], players, coaches),
    ).toMatch(/manager/);
  });
  it("caps starters per team at 11", () => {
    const many = new Map(Array.from({ length: 12 }, (_, i) => [`p${i}`, "t1"] as const));
    const ratings = [...many.keys()].map((playerId) => ({
      playerId,
      role: "STARTER" as const,
      score: 6,
    }));
    expect(validateSubmission(ratings, many, coaches)).toMatch(/11 starters/);
  });
});
