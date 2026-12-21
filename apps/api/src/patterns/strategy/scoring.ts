/**
 * DESIGN PATTERN: Strategy (behavioral) - the matchmaking "AI" (FR-14, FR-15, FR-16)
 *
 * The matchmaking service needs a way to score how well a player fits a game.
 * The scoring algorithm is a strategy behind one interface, so we can swap the
 * rule-based version for a learned model later without changing the service.
 *
 * Fairness (NFR-12): a strategy only ever receives the features below.
 * Gender, nationality and ethnicity are not in the data model at all.
 */
import type { Level } from "@prisma/client";

export interface PlayerFeatures {
  userId: number;
  /** level per sport id */
  levels: Map<number, Level>;
  /** weekly availability windows */
  availability: { weekday: number; startHour: number; endHour: number }[];
  /** user ids this player has already played with */
  pastTeammates: Set<number>;
  /** first-semester or exchange student */
  newToAui?: boolean;
  /** Elo rating per sport id (ranked play) */
  ratings?: Map<number, number>;
}

export interface GameFeatures {
  sportId: number;
  sportName: string;
  weekday: number;
  startHour: number;
  level: Level | null; // level the host asked for, if any
  memberIds: number[];
  capacity: number;
  ranked?: boolean;
  newcomersWelcome?: boolean;
  /** average rating of the players already in the game (ranked games) */
  avgRating?: number;
}

export interface MatchScore {
  score: number; // 0..100
  reasons: string[]; // shown to the student (FR-15)
}

export interface ScoringStrategy {
  readonly name: string;
  score(player: PlayerFeatures, game: GameFeatures): MatchScore;
}

const LEVEL_RANK: Record<Level, number> = { BEGINNER: 0, INTERMEDIATE: 1, ADVANCED: 2 };
const LEVEL_LABEL: Record<Level, string> = { BEGINNER: "Beginner", INTERMEDIATE: "Intermediate", ADVANCED: "Advanced" };

/** Weighted, explainable score: sport 40, level 25, schedule 20, social 10, urgency 5. */
export class WeightedRuleScoring implements ScoringStrategy {
  readonly name = "weighted-rules-v1";

  score(player: PlayerFeatures, game: GameFeatures): MatchScore {
    const reasons: string[] = [];
    let score = 0;

    const playerLevel = player.levels.get(game.sportId);
    if (playerLevel) {
      score += 40;
      reasons.push(`Plays ${game.sportName}`);
    }

    if (playerLevel && game.level) {
      const gap = Math.abs(LEVEL_RANK[playerLevel] - LEVEL_RANK[game.level]);
      if (gap === 0) { score += 25; reasons.push(`Same level (${LEVEL_LABEL[game.level]})`); }
      else if (gap === 1) { score += 12; reasons.push(`Close level (${LEVEL_LABEL[playerLevel]})`); }
    } else if (playerLevel) {
      score += 15; // the host did not set a level: any level is fine
    }

    const free = player.availability.some(
      (a) => a.weekday === game.weekday && a.startHour <= game.startHour && a.endHour > game.startHour,
    );
    if (free) { score += 20; reasons.push(`Free at ${game.startHour}:00`); }

    const known = game.memberIds.filter((id) => player.pastTeammates.has(id)).length;
    if (known > 0) {
      score += Math.min(10, known * 5);
      reasons.push(known === 1 ? "Played with 1 of them before" : `Played with ${known} of them before`);
    }

    // Social lobbies: help newcomers (and anyone) meet new people
    if (game.newcomersWelcome) {
      if (player.newToAui) { score += 15; reasons.push("Newcomers welcome"); }
      else { score += 5; reasons.push("Open to new people"); }
    }

    const filled = game.memberIds.length / game.capacity;
    score += Math.round(filled * 5);
    const left = game.capacity - game.memberIds.length;
    if (left === 1) reasons.push("Only 1 spot left");

    return { score: Math.min(100, score), reasons };
  }
}

/**
 * A second strategy, for ranked lobbies: it wraps another strategy (here the weighted
 * rules) and adds rating closeness, so ranked games pair players of similar strength.
 */
export class RatingAwareScoring implements ScoringStrategy {
  readonly name = "rating-aware-v1";
  constructor(private base: ScoringStrategy) {}

  score(player: PlayerFeatures, game: GameFeatures): MatchScore {
    const result = this.base.score(player, game);
    if (!game.ranked || game.avgRating === undefined) return result;
    const mine = player.ratings?.get(game.sportId) ?? 1000;
    const gap = Math.abs(mine - game.avgRating);
    let { score } = result;
    const reasons = [...result.reasons];
    if (gap <= 100) { score += 10; reasons.push(`Similar rating (${Math.round(game.avgRating)})`); }
    else if (gap > 300) { score -= 15; reasons.push(`Rating gap (${Math.round(game.avgRating)} vs ${mine})`); }
    return { score: Math.max(0, Math.min(100, score)), reasons };
  }
}

export const defaultScoring: ScoringStrategy = new RatingAwareScoring(new WeightedRuleScoring());
