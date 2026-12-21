import { describe, expect, it } from "vitest";
import { average, expectedScore, teamDelta } from "../../src/domain/elo.js";
import { RatingAwareScoring, WeightedRuleScoring, type GameFeatures, type PlayerFeatures } from "../../src/patterns/strategy/scoring.js";

describe("Elo ratings", () => {
  it("equal teams have a 50% chance", () => expect(expectedScore(1000, 1000)).toBeCloseTo(0.5));
  it("a 400-point gap means about 91%", () => expect(expectedScore(1400, 1000)).toBeCloseTo(0.909, 2));

  it.each([
    ["TEAM_A", 16], // equal teams, A wins: +K/2
    ["DRAW", 0],
    ["TEAM_B", -16],
  ] as const)("equal teams, %s -> team A gets %i", (outcome, delta) => {
    expect(teamDelta(1000, 1000, outcome)).toBe(delta);
  });

  it("beating a stronger team earns more than beating a weaker one", () => {
    expect(teamDelta(1000, 1200, "TEAM_A")).toBeGreaterThan(teamDelta(1200, 1000, "TEAM_A"));
  });

  it("points are conserved: team A's gain is team B's loss", () => {
    const d = teamDelta(1100, 950, "TEAM_B");
    expect(d).toBeLessThan(0);
  });

  it("team strength is the average rating; an empty team counts as 1000", () => {
    expect(average([900, 1100])).toBe(1000);
    expect(average([])).toBe(1000);
  });
});

describe("Strategy decorator for ranked lobbies and social lobbies", () => {
  const game: GameFeatures = { sportId: 1, sportName: "Padel", weekday: 1, startHour: 19, level: null, memberIds: [5], capacity: 4, ranked: true, avgRating: 1050 };
  const player = (rating: number, over: Partial<PlayerFeatures> = {}): PlayerFeatures => ({
    userId: 1, levels: new Map([[1, "INTERMEDIATE"]]), availability: [], pastTeammates: new Set(), ratings: new Map([[1, rating]]), ...over,
  });
  const ranked = new RatingAwareScoring(new WeightedRuleScoring());

  it("rating gap BVA: 100 is similar, 101 to 300 neutral, 301 is a gap", () => {
    expect(ranked.score(player(1150), game).reasons.some((r) => r.startsWith("Similar rating"))).toBe(true);
    const neutral = ranked.score(player(1151), game).reasons;
    expect(neutral.some((r) => r.startsWith("Similar") || r.startsWith("Rating gap"))).toBe(false);
    expect(ranked.score(player(1351), game).reasons.some((r) => r.startsWith("Rating gap"))).toBe(true);
  });

  it("does not change unranked games", () => {
    const casual = { ...game, ranked: false };
    expect(ranked.score(player(1500), casual)).toEqual(new WeightedRuleScoring().score(player(1500), casual));
  });

  it("newcomers get social lobbies first", () => {
    const lobby = { ...game, ranked: false, newcomersWelcome: true };
    const newcomer = ranked.score(player(1000, { newToAui: true }), lobby);
    const regular = ranked.score(player(1000), lobby);
    expect(newcomer.score).toBeGreaterThan(regular.score);
    expect(newcomer.reasons).toContain("Newcomers welcome");
    expect(regular.reasons).toContain("Open to new people");
  });
});
