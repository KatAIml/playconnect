/**
 * Elo ratings for ranked lobbies (team version).
 * Each team's strength is the average rating of its players. Every player of a
 * team gains or loses the same number of points.
 */
export const START_RATING = 1000;
export const K_FACTOR = 32;

/** Probability that a team rated `a` beats a team rated `b`. */
export function expectedScore(a: number, b: number): number {
  return 1 / (1 + 10 ** ((b - a) / 400));
}

export type Outcome = "TEAM_A" | "TEAM_B" | "DRAW";

/** Points team A gains (team B gets the opposite). */
export function teamDelta(avgA: number, avgB: number, outcome: Outcome, k = K_FACTOR): number {
  const actual = outcome === "TEAM_A" ? 1 : outcome === "DRAW" ? 0.5 : 0;
  return Math.round(k * (actual - expectedScore(avgA, avgB)));
}

export const average = (xs: number[]) => (xs.length ? xs.reduce((s, x) => s + x, 0) / xs.length : START_RATING);
