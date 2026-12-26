import { describe, expect, it } from "vitest";
import { TRIVIA } from "./trivia";
import { normalizeForMatch, resolveAnswer } from "./match-answer";

function resolve(questionId: string, typed: string) {
  const question = TRIVIA.find((q) => q.id === questionId)!;
  const candidates = question.answers.flatMap((answer) =>
    [answer.name, ...(answer.aliases ?? [])].map((label) => ({
      id: answer.id,
      normalized: normalizeForMatch(label),
    })),
  );
  return resolveAnswer(normalizeForMatch(typed), candidates);
}

describe("trivia", () => {
  it("has unique question and answer ids", () => {
    expect(new Set(TRIVIA.map((q) => q.id)).size).toBe(TRIVIA.length);
    for (const q of TRIVIA) {
      expect(new Set(q.answers.map((a) => a.id)).size).toBe(q.answers.length);
    }
  });

  it("accepts surnames, accents and nicknames", () => {
    expect(resolve("bar-bay-2020", "muller")).toEqual({ status: "exact", id: "thomas-muller" });
    expect(resolve("bra-ger-2014", "schurrle")).toEqual({ status: "exact", id: "andre-schurrle" });
    expect(resolve("ballon-2000-2025", "cr7")).toEqual({
      status: "exact",
      id: "cristiano-ronaldo",
    });
  });

  it("asks which Ronaldo", () => {
    expect(resolve("ballon-2000-2025", "ronaldo").status).toBe("ambiguous");
  });
});
