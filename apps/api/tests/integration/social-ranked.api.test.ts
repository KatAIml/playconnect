/** Social lobbies, filling a team, ranked results and leaderboards, through the real API and database. */
import request from "supertest";
import { beforeEach, describe, expect, it } from "vitest";
import { createApp } from "../../src/app.js";
import { prisma } from "../../src/data/prisma.js";
import { toDbDate, today } from "../../src/domain/time.js";
import { resetWorld } from "./fixtures.js";

const app = createApp();
let w: Awaited<ReturnType<typeof resetWorld>>;
beforeEach(async () => { w = await resetWorld(); });

const book = (token: string, hour: number, extra: object = {}) =>
  request(app).post("/api/bookings").set("authorization", token)
    .send({ facilityId: w.court.id, sportId: w.padel.id, date: w.tomorrow, startHour: hour, type: "MIXED", ...extra });

/** Moves a game into the past so a result can be recorded. */
const moveToPast = (bookingId: number) =>
  prisma.booking.update({ where: { id: bookingId }, data: { date: toDbDate("2026-01-05") } });

describe("social lobbies", () => {
  it("shows 'newcomers welcome' games to a new student first, in the social view", async () => {
    await prisma.user.update({ where: { id: w.lina.id }, data: { newToAui: true } });
    const lobby = await book(w.sara.token, 18, { newcomersWelcome: true });
    await book(w.omar.token, 19);

    const social = await request(app).get("/api/games/board?view=social").set("authorization", w.lina.token);
    expect(social.body.map((g: { id: number }) => g.id)).toEqual([lobby.body.game.id]);
    expect(social.body[0].match.reasons).toContain("Newcomers welcome");

    const all = await request(app).get("/api/games/board").set("authorization", w.lina.token);
    expect(all.body[0].id).toBe(lobby.body.game.id);
  });

  it("a private game cannot be a newcomers lobby, and a club game cannot be ranked", async () => {
    const priv = await book(w.sara.token, 14, { type: "PRIVATE", newcomersWelcome: true });
    expect(priv.body.game.newcomersWelcome).toBe(false);
    const club = await book(w.omar.token, 15, { type: "CLUB", ranked: true });
    expect(club.status).toBe(400);
  });

  it("'need players' lists games starting within 24 hours", async () => {
    const res = await request(app).get("/api/games/board?view=soon").set("authorization", w.omar.token);
    expect(res.status).toBe(200);
    expect(res.body.every((g: { startsInHours: number }) => g.startsInHours <= 24)).toBe(true);
  });

  it("'fill my team' invites the best matches, as many as the free spots", async () => {
    const created = await book(w.sara.token, 18);
    const res = await request(app).post(`/api/games/${created.body.game.id}/invite-top`).set("authorization", w.sara.token).send({});
    expect(res.status).toBe(201);
    expect(res.body.invited.length).toBe(2); // Omar and Lina play padel; 3 spots free
    expect(await prisma.joinRequest.count({ where: { gameId: created.body.game.id, status: "INVITED" } })).toBe(2);
  });
});

describe("ranked lobby", () => {
  async function playedRankedGame() {
    const created = await book(w.sara.token, 17, { ranked: true });
    const gameId = created.body.game.id;
    for (const p of [w.omar, w.lina]) {
      const r = await request(app).post(`/api/games/${gameId}/requests`).set("authorization", p.token).send({});
      await request(app).post(`/api/requests/${r.body.id}/answer`).set("authorization", w.sara.token).send({ accept: true });
    }
    await moveToPast(created.body.bookingId);
    return gameId;
  }

  it("records the result and updates Elo ratings; the leaderboard shows them", async () => {
    const gameId = await playedRankedGame();
    const res = await request(app).post(`/api/games/${gameId}/result`).set("authorization", w.sara.token)
      .send({ teamA: [w.sara.id, w.lina.id], teamB: [w.omar.id], outcome: "TEAM_A", scoreA: 6, scoreB: 3 });
    expect(res.status).toBe(201);
    const after = Object.fromEntries(res.body.changes.map((c: { userId: number; after: number }) => [c.userId, c.after]));
    expect(after[w.sara.id]).toBe(1016);
    expect(after[w.omar.id]).toBe(984);

    const board = await request(app).get(`/api/leaderboard?sportId=${w.padel.id}`).set("authorization", w.omar.token);
    expect(board.body.ranked.map((r: { name: string }) => r.name).slice(0, 2)).toEqual(expect.arrayContaining(["Sara Benali", "Lina Chraibi"]));
    expect(board.body.me).toMatchObject({ rank: 3, rating: 984, games: 1, wins: 0 });
    expect(await prisma.notification.count({ where: { type: "result" } })).toBe(3);

    const again = await request(app).post(`/api/games/${gameId}/result`).set("authorization", w.sara.token)
      .send({ teamA: [w.sara.id], teamB: [w.omar.id, w.lina.id], outcome: "DRAW" });
    expect(again.status).toBe(409);
  });

  it("refuses teams that do not match the players", async () => {
    const gameId = await playedRankedGame();
    const res = await request(app).post(`/api/games/${gameId}/result`).set("authorization", w.sara.token)
      .send({ teamA: [w.sara.id], teamB: [w.omar.id], outcome: "TEAM_A" });
    expect(res.status).toBe(400);
  });

  it("only the host records results, and only after the game started", async () => {
    const created = await book(w.sara.token, 17, { ranked: true });
    const early = await request(app).post(`/api/games/${created.body.game.id}/result`).set("authorization", w.sara.token)
      .send({ teamA: [w.sara.id], teamB: [w.omar.id], outcome: "TEAM_A" });
    expect(early.status).toBe(400);
    const notHost = await request(app).post(`/api/games/${created.body.game.id}/result`).set("authorization", w.omar.token)
      .send({ teamA: [w.sara.id], teamB: [w.omar.id], outcome: "TEAM_A" });
    expect(notHost.status).toBe(403);
  });

  it("most active and most social boards count games and different teammates", async () => {
    const gameId = await playedRankedGame();
    await prisma.booking.updateMany({ where: { game: { id: gameId } }, data: { date: toDbDate(today()) } });
    const board = await request(app).get(`/api/leaderboard?sportId=${w.padel.id}`).set("authorization", w.sara.token);
    expect(board.body.mostActive).toHaveLength(3);
    expect(board.body.mostSocial[0].teammates).toBe(2);
  });
});
