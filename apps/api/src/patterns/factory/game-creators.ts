/**
 * DESIGN PATTERN: Factory Method (creational)
 *
 * Problem: a booking becomes one of three kinds of game (FR-09). Each kind has
 * its own rules: who can see it, how many players, whether strangers may ask to join.
 * Without the pattern, those rules would be an if/else chain spread over the services.
 *
 * GameCreator is the "creator": its template method planGame() is the same for every
 * kind, and calls the factory method createPolicy(). Each subclass decides which
 * concrete GamePolicy ("product") to create. Adding a fourth kind (e.g. TOURNAMENT)
 * means adding one subclass, without touching the booking code.
 */
import type { GameType, Level } from "@prisma/client";
import { badRequest } from "../../domain/errors.js";

/** Product interface */
export interface GamePolicy {
  readonly type: GameType;
  /** Shown on the public match board (FR-12)? */
  readonly listedOnBoard: boolean;
  /** Can a stranger send a join request (FR-18)? */
  readonly acceptsJoinRequests: boolean;
  /** Can the result update ratings (ranked lobby)? */
  readonly allowsRanked: boolean;
  capacity(requested: number | undefined, sportDefault: number): number;
}

class PrivateGamePolicy implements GamePolicy {
  readonly type = "PRIVATE" as const;
  readonly listedOnBoard = false;
  readonly acceptsJoinRequests = false;
  readonly allowsRanked = true;
  capacity(requested: number | undefined, sportDefault: number) {
    return clamp(requested ?? sportDefault, 2, sportDefault);
  }
}

class MixedGamePolicy implements GamePolicy {
  readonly type = "MIXED" as const;
  readonly listedOnBoard = true;
  readonly acceptsJoinRequests = true;
  readonly allowsRanked = true;
  capacity(requested: number | undefined, sportDefault: number) {
    return clamp(requested ?? sportDefault, 2, sportDefault);
  }
}

class ClubGamePolicy implements GamePolicy {
  readonly type = "CLUB" as const;
  readonly listedOnBoard = false;
  readonly acceptsJoinRequests = false;
  readonly allowsRanked = false; // club training sessions are not competitive
  // a club session can take a few extra players (substitutes)
  capacity(requested: number | undefined, sportDefault: number) {
    return clamp(requested ?? sportDefault + 2, 2, sportDefault + 4);
  }
}

export interface GamePlan {
  type: GameType;
  capacity: number;
  level: Level | null;
  note: string | null;
  ranked: boolean;
  newcomersWelcome: boolean;
}

/** Creator */
export abstract class GameCreator {
  /** The factory method */
  protected abstract createPolicy(): GamePolicy;

  /** Template that uses the product; identical for all kinds of game */
  planGame(opts: {
    capacity?: number; sportDefault: number; level?: Level | null; note?: string | null;
    ranked?: boolean; newcomersWelcome?: boolean;
  }): GamePlan {
    const policy = this.createPolicy();
    if (opts.ranked && !policy.allowsRanked) throw badRequest(`${policy.type.toLowerCase()} games cannot be ranked`);
    return {
      ranked: Boolean(opts.ranked),
      // only public lobbies can welcome strangers
      newcomersWelcome: policy.listedOnBoard && Boolean(opts.newcomersWelcome),
      type: policy.type,
      capacity: policy.capacity(opts.capacity, opts.sportDefault),
      level: opts.level ?? null,
      note: opts.note?.trim() || null,
    };
  }

  policy(): GamePolicy {
    return this.createPolicy();
  }
}

export class PrivateGameCreator extends GameCreator {
  protected createPolicy() { return new PrivateGamePolicy(); }
}
export class MixedGameCreator extends GameCreator {
  protected createPolicy() { return new MixedGamePolicy(); }
}
export class ClubGameCreator extends GameCreator {
  protected createPolicy() { return new ClubGamePolicy(); }
}

const creators: Record<GameType, GameCreator> = {
  PRIVATE: new PrivateGameCreator(),
  MIXED: new MixedGameCreator(),
  CLUB: new ClubGameCreator(),
};

/** Picks the creator for a type chosen in the booking form. */
export function creatorFor(type: string): GameCreator {
  const c = creators[type as GameType];
  if (!c) throw badRequest(`Unknown game type: ${type}`);
  return c;
}

function clamp(n: number, min: number, max: number) {
  return Math.min(max, Math.max(min, Math.round(n)));
}
