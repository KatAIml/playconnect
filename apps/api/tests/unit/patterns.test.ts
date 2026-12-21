import { describe, expect, it, vi } from "vitest";
import { ClubGameCreator, MixedGameCreator, PrivateGameCreator, creatorFor } from "../../src/patterns/factory/game-creators.js";
import { WeightedRuleScoring, type GameFeatures, type PlayerFeatures } from "../../src/patterns/strategy/scoring.js";
import { EventBus, type DomainEvent } from "../../src/patterns/observer/event-bus.js";
import { LocalAssistant } from "../../src/patterns/adapter/ai/local.adapter.js";

describe("Factory Method: game creators", () => {
  it("each creator makes the right kind of game", () => {
    expect(new PrivateGameCreator().policy().listedOnBoard).toBe(false);
    expect(new MixedGameCreator().policy().acceptsJoinRequests).toBe(true);
    expect(new ClubGameCreator().policy().type).toBe("CLUB");
  });

  it("capacity is clamped to the sport (BVA: 1, 2, 4, 5 for padel)", () => {
    const c = creatorFor("MIXED");
    expect(c.planGame({ capacity: 1, sportDefault: 4 }).capacity).toBe(2);
    expect(c.planGame({ capacity: 2, sportDefault: 4 }).capacity).toBe(2);
    expect(c.planGame({ capacity: 4, sportDefault: 4 }).capacity).toBe(4);
    expect(c.planGame({ capacity: 5, sportDefault: 4 }).capacity).toBe(4);
  });

  it("club sessions allow substitutes", () => {
    expect(creatorFor("CLUB").planGame({ sportDefault: 10 }).capacity).toBe(12);
  });

  it("rejects an unknown game type", () => {
    expect(() => creatorFor("TOURNAMENT")).toThrow(/Unknown game type/);
  });
});

describe("Strategy: weighted matchmaking score", () => {
  const game: GameFeatures = { sportId: 1, sportName: "Padel", weekday: 1, startHour: 19, level: "INTERMEDIATE", memberIds: [10, 11], capacity: 4 };
  const player = (over: Partial<PlayerFeatures> = {}): PlayerFeatures => ({
    userId: 1, levels: new Map([[1, "INTERMEDIATE"]]), availability: [{ weekday: 1, startHour: 17, endHour: 22 }], pastTeammates: new Set(), ...over,
  });
  const s = new WeightedRuleScoring();

  it("a perfect match scores high and explains why", () => {
    const r = s.score(player({ pastTeammates: new Set([10]) }), game);
    expect(r.score).toBeGreaterThanOrEqual(90);
    expect(r.reasons).toEqual(expect.arrayContaining(["Plays Padel", "Same level (Intermediate)", "Free at 19:00"]));
  });

  it("ranks: same level > close level > other sport", () => {
    const same = s.score(player(), game).score;
    const close = s.score(player({ levels: new Map([[1, "BEGINNER"]]) }), game).score;
    const other = s.score(player({ levels: new Map([[2, "ADVANCED"]]) }), game).score;
    expect(same).toBeGreaterThan(close);
    expect(close).toBeGreaterThan(other);
  });

  it("availability boundary: the end hour is exclusive", () => {
    expect(s.score(player({ availability: [{ weekday: 1, startHour: 17, endHour: 19 }] }), game).reasons).not.toContain("Free at 19:00");
    expect(s.score(player({ availability: [{ weekday: 1, startHour: 19, endHour: 20 }] }), game).reasons).toContain("Free at 19:00");
  });

  it("fairness (NFR-12): the score only depends on sport, level, schedule and history", () => {
    const withExtra = { ...player(), gender: "F", nationality: "MA" } as unknown as PlayerFeatures;
    expect(s.score(withExtra, game)).toEqual(s.score(player(), game));
  });
});

describe("Observer: event bus", () => {
  const event: DomainEvent = { type: "game.full", gameId: 1, memberIds: [1, 2] };

  it("notifies every subscribed observer", async () => {
    const bus = new EventBus();
    const a = { update: vi.fn() }, b = { update: vi.fn() };
    bus.subscribe(a); bus.subscribe(b);
    await bus.publish(event);
    expect(a.update).toHaveBeenCalledWith(event);
    expect(b.update).toHaveBeenCalledWith(event);
  });

  it("one failing observer does not stop the others", async () => {
    const bus = new EventBus();
    const ok = { update: vi.fn() };
    bus.subscribe({ update: () => { throw new Error("boom"); } });
    bus.subscribe(ok);
    vi.spyOn(console, "error").mockImplementation(() => {});
    await bus.publish(event);
    expect(ok.update).toHaveBeenCalled();
  });

  it("unsubscribed observers are not notified", async () => {
    const bus = new EventBus();
    const o = { update: vi.fn() };
    const off = bus.subscribe(o);
    off();
    await bus.publish(event);
    expect(o.update).not.toHaveBeenCalled();
  });
});

describe("Smart search: simulated assistant (local, no external API)", () => {
  const ctx = { today: "2026-12-21", weekday: "Monday" };
  const rules = new LocalAssistant();

  it.each([
    ["padel tonight after 7, intermediate", { sport: "Padel", level: "INTERMEDIATE", date: "2026-12-21", afterHour: 19 }],
    ["tennis tomorrow for a beginner", { sport: "Tennis", level: "BEGINNER", date: "2026-12-22" }],
    ["foot ce soir", { sport: "Football", date: "2026-12-21", afterHour: 18 }],
    ["basketball on friday before 8pm", { sport: "Basketball", date: "2026-12-25", beforeHour: 20 }],
  ])("rule adapter understands %j", async (q, expected) => {
    expect(await rules.parseSearch(q, ctx)).toMatchObject(expected);
  });

  it.each([
    ["tennis ghedda", { sport: "Tennis", date: "2026-12-22" }],
    ["padel demain avant 9h", { sport: "Padel", date: "2026-12-22", beforeHour: 9 }],
    ["something to play", { sport: null, level: null, date: null }],
  ])("handles French, Darija and vague requests: %j", async (q, expected) => {
    expect(await rules.parseSearch(q, ctx)).toMatchObject(expected);
  });

  it("writes an invitation from the game facts only", async () => {
    const msg = await rules.inviteMessage({ hostName: "Sara Benali", sport: "Padel", facility: "Padel Court", date: "2026-12-22", hour: 20, filled: 2, capacity: 4, level: "INTERMEDIATE" });
    expect(msg).toContain("Sara");
    expect(msg).toContain("need 2 more players");
  });
});
