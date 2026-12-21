/**
 * Integration tests: HTTP -> controllers -> services -> PostgreSQL, through the real Express app.
 * They follow the acceptance scenarios of our requirements (Sara's padel game, NFR-05, FR-31).
 */
import request from "supertest";
import { beforeEach, describe, expect, it } from "vitest";
import { createApp } from "../../src/app.js";
import { prisma } from "../../src/data/prisma.js";
import { makeStudents, resetWorld } from "./fixtures.js";

const app = createApp();
let w: Awaited<ReturnType<typeof resetWorld>>;

beforeEach(async () => { w = await resetWorld(); });

const book = (token: string, hour: number, extra: object = {}) =>
  request(app).post("/api/bookings").set("authorization", token)
    .send({ facilityId: w.court.id, sportId: w.padel.id, date: w.tomorrow, startHour: hour, type: "MIXED", ...extra });

describe("sign-in (FR-01)", () => {
  it("only accepts AUI email addresses", async () => {
    const res = await request(app).post("/api/auth/register").send({ email: "someone@gmail.com", name: "Some One", password: "longenough1" });
    expect(res.status).toBe(400);
    expect(res.body.error).toMatch(/aui\.ma/);
  });

  it("registers and signs in an AUI student", async () => {
    const reg = await request(app).post("/api/auth/register").send({ email: "New.Student@aui.ma", name: "New Student", password: "longenough1" });
    expect(reg.status).toBe(201);
    const login = await request(app).post("/api/auth/login").send({ email: "new.student@aui.ma", password: "longenough1" });
    expect(login.status).toBe(200);
    expect(login.body.token).toBeTruthy();
    const bad = await request(app).post("/api/auth/login").send({ email: "new.student@aui.ma", password: "wrong-password" });
    expect(bad.status).toBe(401);
  });

  it("protects the API", async () => {
    expect((await request(app).get("/api/games/board")).status).toBe(401);
  });
});

describe("booking (FR-05 to FR-08)", () => {
  it("books a free slot, creates the game and prices the lights", async () => {
    const res = await book(w.sara.token, 19);
    expect(res.status).toBe(201);
    expect(res.body.price).toBe(60); // 40 MAD + 20 MAD lights after 18:00
    expect(res.body.game).toMatchObject({ type: "MIXED", capacity: 4, filled: 1 });

    const grid = await request(app).get(`/api/facilities/${w.court.id}/slots?date=${w.tomorrow}`).set("authorization", w.omar.token);
    const slot = grid.body.slots.find((s: { hour: number }) => s.hour === 19);
    expect(slot.state).toBe("BOOKED");
    expect(grid.body.slots.find((s: { hour: number }) => s.hour === 21).state).toBe("TEAM");
  });

  it("refuses a second booking of the same slot (FR-07)", async () => {
    expect((await book(w.sara.token, 15)).status).toBe(201);
    const second = await book(w.omar.token, 15);
    expect(second.status).toBe(409);
  });

  it("NFR-05: 50 students booking the same slot at once -> exactly one confirmed booking", async () => {
    const tokens = await makeStudents(50);
    const results = await Promise.all(tokens.map((t) => book(t, 10)));
    expect(results.filter((r) => r.status === 201)).toHaveLength(1);
    expect(results.filter((r) => r.status === 409)).toHaveLength(49);
    expect(await prisma.booking.count({ where: { startHour: 10, status: "CONFIRMED" } })).toBe(1);
  });

  it("never overrides a protected team period", async () => {
    const res = await book(w.sara.token, 21);
    expect(res.status).toBe(409);
    expect(res.body.error).toMatch(/AUI Padel team/);
  });

  it("refuses a sport the facility does not offer", async () => {
    const res = await book(w.sara.token, 12, { sportId: w.football.id });
    expect(res.status).toBe(400);
  });

  it("refuses hours outside opening time (BVA: 7 refused, 8 accepted, 22 accepted, 23 refused)", async () => {
    expect((await book(w.sara.token, 7)).status).toBe(400);
    expect((await book(w.sara.token, 23)).status).toBe(400);
    expect((await book(w.sara.token, 8)).status).toBe(201);
    expect((await book(w.omar.token, 20)).status).toBe(201);
  });

  it("applies the weekly cap of 2 bookings", async () => {
    expect((await book(w.sara.token, 9)).status).toBe(201);
    expect((await book(w.sara.token, 11)).status).toBe(201);
    const third = await book(w.sara.token, 13);
    expect(third.status).toBe(409);
    expect(third.body.error).toMatch(/limit of 2/);
  });

  it("cancelling frees the slot immediately (FR-11)", async () => {
    const first = await book(w.sara.token, 16);
    const cancel = await request(app).post(`/api/bookings/${first.body.bookingId}/cancel`).set("authorization", w.sara.token).send({});
    expect(cancel.status).toBe(200);
    expect(cancel.body.refund).toBeLessThanOrEqual(cancel.body.price);
    expect((await book(w.omar.token, 16)).status).toBe(201);
  });

  it("only the host can cancel", async () => {
    const first = await book(w.sara.token, 17);
    const res = await request(app).post(`/api/bookings/${first.body.bookingId}/cancel`).set("authorization", w.omar.token).send({});
    expect(res.status).toBe(403);
  });
});

describe("Sara's scenario: fill a Mixed game (FR-12, FR-18, FR-19)", () => {
  it("Omar finds the game, asks to join, Sara accepts, both are notified", async () => {
    const created = await book(w.sara.token, 19, { level: "INTERMEDIATE" });
    const gameId = created.body.game.id;

    const board = await request(app).get("/api/games/board").set("authorization", w.omar.token);
    const g = board.body.find((x: { id: number }) => x.id === gameId);
    expect(g.match.score).toBeGreaterThan(80);
    expect(g.match.reasons).toContain("Same level (Intermediate)");

    const req = await request(app).post(`/api/games/${gameId}/requests`).set("authorization", w.omar.token).send({ message: "Hi! Intermediate here" });
    expect(req.status).toBe(201);
    const again = await request(app).post(`/api/games/${gameId}/requests`).set("authorization", w.omar.token).send({});
    expect(again.status).toBe(409);

    const ans = await request(app).post(`/api/requests/${req.body.id}/answer`).set("authorization", w.sara.token).send({ accept: true });
    expect(ans.body).toMatchObject({ status: "ACCEPTED", filled: 2, capacity: 4 });

    const detail = await request(app).get(`/api/games/${gameId}`).set("authorization", w.omar.token);
    expect(detail.body.members.map((m: { name: string }) => m.name)).toEqual(expect.arrayContaining(["Sara Benali", "Omar Idrissi"]));

    expect(await prisma.notification.count({ where: { userId: w.sara.id, type: "request" } })).toBe(1);
    expect(await prisma.notification.count({ where: { userId: w.omar.id, type: "answer" } })).toBe(1);
  });

  it("suggests compatible players and lets the host invite them (FR-16, FR-21)", async () => {
    const created = await book(w.sara.token, 18);
    const gameId = created.body.game.id;
    const sugg = await request(app).get(`/api/games/${gameId}/suggestions`).set("authorization", w.sara.token);
    expect(sugg.body.length).toBeGreaterThan(0);
    expect(sugg.body.length).toBeLessThanOrEqual(10);
    const lina = sugg.body.find((s: { id: number }) => s.id === w.lina.id);
    expect(lina.match.reasons).toContain("Plays Padel");

    const inv = await request(app).post(`/api/games/${gameId}/invite`).set("authorization", w.sara.token).send({ userId: w.lina.id });
    expect(inv.body.status).toBe("INVITED");
    const accept = await request(app).post(`/api/invitations/${inv.body.id}/respond`).set("authorization", w.lina.token).send({ accept: true });
    expect(accept.body.status).toBe("ACCEPTED");
  });

  it("a private game is not on the board and refuses join requests", async () => {
    const created = await book(w.sara.token, 14, { type: "PRIVATE" });
    const board = await request(app).get("/api/games/board").set("authorization", w.omar.token);
    expect(board.body.find((x: { id: number }) => x.id === created.body.game.id)).toBeUndefined();
    const req = await request(app).post(`/api/games/${created.body.game.id}/requests`).set("authorization", w.omar.token).send({});
    expect(req.status).toBe(403);
  });
});

describe("staff (FR-31, FR-34)", () => {
  it("closing a booked slot cancels it with a full refund and notifies the players", async () => {
    const created = await book(w.sara.token, 12);
    const res = await request(app).post("/api/staff/blocks").set("authorization", w.nadia.token)
      .send({ facilityId: w.court.id, date: w.tomorrow, startHour: 12, reason: "Net repair" });
    expect(res.status).toBe(201);
    expect(res.body.cancelledBooking.refund).toBe(created.body.price);
    expect(await prisma.notification.count({ where: { userId: w.sara.id, type: "closed" } })).toBe(1);
    expect((await book(w.omar.token, 12)).status).toBe(409);
  });

  it("students cannot use staff tools", async () => {
    expect((await request(app).get("/api/staff/overview").set("authorization", w.sara.token)).status).toBe(403);
  });

  it("staff can change the weekly cap", async () => {
    await request(app).put("/api/staff/rules").set("authorization", w.nadia.token).send({ weeklyCap: 3 });
    for (const h of [9, 11, 13]) expect((await book(w.sara.token, h)).status).toBe(201);
  });
});

describe("AI assistant endpoint", () => {
  it("turns a sentence into filters and results (rule-based fallback without an API key)", async () => {
    await book(w.sara.token, 19, { level: "INTERMEDIATE" });
    const res = await request(app).post("/api/assistant/search").set("authorization", w.omar.token).send({ query: "padel tomorrow after 6pm, intermediate" });
    expect(res.status).toBe(200);
    expect(res.body.source).toBe("rules");
    expect(res.body.filters).toMatchObject({ sport: "Padel", level: "INTERMEDIATE", date: w.tomorrow, afterHour: 18 });
    expect(res.body.games).toHaveLength(1);
    expect(res.body.freeSlots.every((s: { hour: number }) => s.hour >= 18)).toBe(true);
  });
});
