import { describe, expect, it } from "vitest";
import {
  normalizeForMatch,
  normalizeTeamForMatch,
  resolveAnswer,
  levenshtein,
} from "./match-answer";

const players = [
  "Erling Haaland",
  "Kylian Mbappé",
  "Bruno Fernandes",
  "Bernardo Silva",
  "David Silva",
  "Jean-Clair Todibo",
  "Mohamed Salah",
].map((name) => ({ id: name, normalized: normalizeForMatch(name) }));

describe("resolveAnswer", () => {
  it("shoots straight away on an exact or unique-word match", () => {
    expect(resolveAnswer(normalizeForMatch("Erling Haaland"), players)).toEqual({
      status: "exact",
      id: "Erling Haaland",
    });
    expect(resolveAnswer(normalizeForMatch("haaland"), players)).toEqual({
      status: "exact",
      id: "Erling Haaland",
    });
    expect(resolveAnswer(normalizeForMatch("MBAPPE"), players)).toEqual({
      status: "exact",
      id: "Kylian Mbappé",
    });
    expect(resolveAnswer(normalizeForMatch("todibo"), players)).toEqual({
      status: "exact",
      id: "Jean-Clair Todibo",
    });
  });

  it("asks for confirmation on a typo", () => {
    expect(resolveAnswer(normalizeForMatch("haland"), players)).toEqual({
      status: "fuzzy",
      id: "Erling Haaland",
    });
    expect(resolveAnswer(normalizeForMatch("mbape"), players)).toEqual({
      status: "fuzzy",
      id: "Kylian Mbappé",
    });
    expect(resolveAnswer(normalizeForMatch("brunno fernandes"), players)).toEqual({
      status: "fuzzy",
      id: "Bruno Fernandes",
    });
    expect(resolveAnswer(normalizeForMatch("mo salha"), players).status).toBe("none"); // short token can't be fixed
    expect(resolveAnswer(normalizeForMatch("mohamed salha"), players)).toEqual({
      status: "fuzzy",
      id: "Mohamed Salah",
    });
  });

  it("makes them choose when several fit", () => {
    const result = resolveAnswer(normalizeForMatch("silva"), players);
    expect(result.status).toBe("ambiguous");
    if (result.status === "ambiguous")
      expect(result.ids.sort()).toEqual(["Bernardo Silva", "David Silva"]);
  });

  it("rejects things that aren't close to any answer", () => {
    expect(resolveAnswer(normalizeForMatch("cristiano"), players).status).toBe("none");
    expect(resolveAnswer("", players).status).toBe("none");
  });
});

describe("helpers", () => {
  it("levenshtein counts edits", () => {
    expect(levenshtein("haland", "haaland")).toBe(1);
    expect(levenshtein("abc", "abc")).toBe(0);
  });
  it("drops club filler words", () => {
    expect(normalizeTeamForMatch("Arsenal FC")).toBe("arsenal");
  });
});
