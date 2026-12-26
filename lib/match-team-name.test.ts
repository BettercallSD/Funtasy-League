import { describe, expect, it } from "vitest";
import { matchTeamByName } from "./match-team-name";

const teams = [
  { id: "milan", name: "AC Milan" },
  { id: "inter", name: "Inter Milan" },
  { id: "bayern", name: "Bayern Munich" },
  { id: "gladbach", name: "Borussia M'gladbach" },
  { id: "lyon", name: "Lyon" },
  { id: "brest", name: "Brest" },
  { id: "rennes", name: "Rennes" },
  { id: "city", name: "Manchester City" },
];

describe("matchTeamByName", () => {
  it("maps official names that share no word with ours", () => {
    expect(matchTeamByName("FC Internazionale Milano", teams)).toBe("inter");
    expect(matchTeamByName("FC Bayern München", teams)).toBe("bayern");
    expect(matchTeamByName("Borussia Mönchengladbach", teams)).toBe("gladbach");
    expect(matchTeamByName("Olympique Lyonnais", teams)).toBe("lyon");
    expect(matchTeamByName("Stade Brestois 29", teams)).toBe("brest");
    expect(matchTeamByName("Stade Rennais FC 1901", teams)).toBe("rennes");
  });

  it("never hands Inter's squad to AC Milan", () => {
    expect(matchTeamByName("AC Milan", teams)).toBe("milan");
    expect(matchTeamByName("FC Internazionale Milano", teams)).not.toBe("milan");
  });

  it("still matches ordinary suffix differences", () => {
    expect(matchTeamByName("Manchester City FC", teams)).toBe("city");
  });
});
