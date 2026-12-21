/**
 * Demo data for PlayConnect.
 * Facilities, prices and team periods follow the AUI Smart Sports SRS (Athletics interviews).
 * The personas (Sara, Ilias, Lukas, Mehdi, Nadia) come from our requirements document.
 * Every demo account uses the password below.
 *
 *   npm run db:seed
 */
import { PrismaClient, type Level, type GameType } from "@prisma/client";
import bcrypt from "bcryptjs";
import { average, teamDelta, type Outcome } from "../src/domain/elo.js";

const prisma = new PrismaClient();
export const DEMO_PASSWORD = "playconnect2026";

// small deterministic random generator, so every seed gives the same data
let state = 20261221;
const rand = () => ((state = (state * 1103515245 + 12345) % 2 ** 31) / 2 ** 31);
const pick = <T,>(a: T[]) => a[Math.floor(rand() * a.length)];

const todayStr = () =>
  new Intl.DateTimeFormat("en-CA", { timeZone: "Africa/Casablanca", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
const day = (offset: number) => {
  const d = new Date(`${todayStr()}T00:00:00.000Z`);
  d.setUTCDate(d.getUTCDate() + offset);
  return d;
};

const LEVELS: Level[] = ["BEGINNER", "INTERMEDIATE", "ADVANCED"];

async function main() {
  // On a server start we only seed an empty database, never wipe real data.
  if (process.argv.includes("--if-empty") && (await prisma.user.count()) > 0) {
    console.log("Database already has data: seed skipped.");
    return;
  }
  // wipe (children first)
  await prisma.$transaction([
    prisma.notification.deleteMany(), prisma.report.deleteMany(), prisma.gameResult.deleteMany(), prisma.rating.deleteMany(), prisma.joinRequest.deleteMany(),
    prisma.gameMember.deleteMany(), prisma.game.deleteMany(), prisma.booking.deleteMany(),
    prisma.slotBlock.deleteMany(), prisma.timetableEntry.deleteMany(), prisma.facilitySport.deleteMany(),
    prisma.facility.deleteMany(), prisma.availability.deleteMany(), prisma.interest.deleteMany(),
    prisma.user.deleteMany(), prisma.sport.deleteMany(), prisma.bookingRule.deleteMany(),
  ]);

  const sports = Object.fromEntries(
    await Promise.all(
      ([["Padel", 4], ["Tennis", 4], ["Futsal", 10], ["Basketball", 10], ["Football", 14]] as const).map(async ([name, n]) => [
        name, await prisma.sport.create({ data: { name, playersPerGame: n } }),
      ]),
    ),
  ) as Record<string, { id: number; playersPerGame: number }>;

  const facilityData = [
    { name: "Padel Court", kind: "court", openHour: 8, closeHour: 23, pricePerHour: 40, lightsFee: 20, sports: ["Padel"] },
    { name: "Tennis Court 1", kind: "court", openHour: 8, closeHour: 22, pricePerHour: 40, lightsFee: 20, sports: ["Tennis"] },
    { name: "Tennis Court 2", kind: "court", openHour: 8, closeHour: 22, pricePerHour: 40, lightsFee: 20, sports: ["Tennis"] },
    { name: "Futsal Court", kind: "court", openHour: 8, closeHour: 23, pricePerHour: 40, lightsFee: 20, sports: ["Futsal", "Basketball"] },
    { name: "Annex Soccer Field", kind: "field", openHour: 18, closeHour: 22, pricePerHour: 100, lightsFee: 0, sports: ["Football"] },
  ];
  const facilities: Record<string, { id: number; pricePerHour: number; lightsFee: number }> = {};
  for (const f of facilityData) {
    facilities[f.name] = await prisma.facility.create({
      data: {
        name: f.name, kind: f.kind, openHour: f.openHour, closeHour: f.closeHour, pricePerHour: f.pricePerHour, lightsFee: f.lightsFee,
        sports: { create: f.sports.map((s) => ({ sportId: sports[s].id })) },
      },
    });
  }

  // Official team periods have priority (SRS): Mon-Thu team sessions on the annex field from 20:00
  const team = [];
  for (const wd of [1, 2, 3, 4]) team.push({ facilityId: facilities["Annex Soccer Field"].id, weekday: wd, startHour: 20, endHour: 22, label: "AUI Football team training" });
  for (const wd of [2, 4]) team.push({ facilityId: facilities["Futsal Court"].id, weekday: wd, startHour: 18, endHour: 20, label: "AUI Futsal team practice" });
  await prisma.timetableEntry.createMany({ data: team });

  await prisma.bookingRule.create({ data: { id: 1, weeklyCap: 2, maxDaysAhead: 7, fullRefundHours: 24 } });

  const hash = await bcrypt.hash(DEMO_PASSWORD, 10);
  const eveningsAll = [0, 1, 2, 3, 4, 5, 6].map((weekday) => ({ weekday, startHour: 17, endHour: 23 }));

  // Personas
  const personas = [
    { email: "s.benali@aui.ma", name: "Sara Benali", bio: "2nd-year Business. Casual padel and football.", interests: [["Padel", "INTERMEDIATE"], ["Football", "BEGINNER"]], availability: eveningsAll },
    { email: "i.mouraba@aui.ma", name: "Ilias Mouraba", bio: "5th-year CS. Football, basketball, padel.", interests: [["Football", "ADVANCED"], ["Basketball", "INTERMEDIATE"], ["Padel", "INTERMEDIATE"]], availability: eveningsAll.filter((a) => a.weekday !== 3) },
    { email: "l.novak@aui.ma", name: "Lukas Novak", newToAui: true, bio: "Exchange student. New on campus, happy to learn.", interests: [["Tennis", "BEGINNER"], ["Padel", "BEGINNER"]], availability: eveningsAll },
    { email: "m.alaoui@aui.ma", name: "Mehdi Alaoui", bio: "Captain of the AUI Football Club.", interests: [["Football", "ADVANCED"], ["Futsal", "ADVANCED"]], availability: eveningsAll },
    { email: "o.idrissi@aui.ma", name: "Omar Idrissi", bio: "Padel every week.", interests: [["Padel", "INTERMEDIATE"], ["Tennis", "INTERMEDIATE"]], availability: eveningsAll },
    { email: "y.tazi@aui.ma", name: "Yasmine Tazi", bio: "Tennis and padel.", interests: [["Padel", "INTERMEDIATE"], ["Tennis", "ADVANCED"]], availability: eveningsAll },
    { email: "l.chraibi@aui.ma", name: "Lina Chraibi", bio: "Sara's friend.", interests: [["Padel", "BEGINNER"]], availability: eveningsAll },
  ] as const;

  const users: Record<string, { id: number }> = {};
  for (const p of personas) {
    users[p.name] = await prisma.user.create({
      data: {
        email: p.email, name: p.name, bio: p.bio, passwordHash: hash, newToAui: "newToAui" in p,
        interests: { create: p.interests.map(([s, level]) => ({ sportId: sports[s].id, level })) },
        availability: { create: [...p.availability] },
      },
    });
  }
  await prisma.user.create({ data: { email: "n.amrani@aui.ma", name: "Nadia Amrani", bio: "Sports Center coordinator", role: "STAFF", passwordHash: hash } });

  // 40 more students
  const first = ["Adam", "Aya", "Hamza", "Salma", "Youssef", "Imane", "Anas", "Kenza", "Zakaria", "Hiba", "Amine", "Nour", "Reda", "Ghita", "Ayoub", "Meryem", "Othmane", "Rim", "Ismail", "Douae"];
  const last = ["Bennani", "El Fassi", "Berrada", "Lahlou", "Ziani", "Kettani", "Haddad", "Sefrioui", "Ouazzani", "Naciri", "Benjelloun", "Amrani", "Squalli", "Filali"];
  const sportNames = Object.keys(sports);
  const students = Object.values(users).map((u) => u.id);
  const usedNames = new Set(Object.keys(users));
  for (let i = 0; i < 40; i++) {
    let f = pick(first), l = pick(last);
    while (usedNames.has(`${f} ${l}`)) { f = pick(first); l = pick(last); }
    usedNames.add(`${f} ${l}`);
    const chosen = [...new Set([pick(sportNames), pick(sportNames), ...(rand() < 0.4 ? [pick(sportNames)] : [])])];
    const days = [0, 1, 2, 3, 4, 5, 6].filter(() => rand() < 0.6);
    const start = pick([16, 17, 18, 19]);
    const u = await prisma.user.create({
      data: {
        email: `${f[0].toLowerCase()}.${l.toLowerCase().replace(/\s/g, "")}${i}@aui.ma`,
        name: `${f} ${l}`, passwordHash: hash, newToAui: rand() < 0.2,
        interests: { create: chosen.map((s) => ({ sportId: sports[s].id, level: pick(LEVELS) })) },
        availability: { create: days.map((weekday) => ({ weekday, startHour: start, endHour: Math.min(23, start + pick([3, 4, 5])) })) },
      },
    });
    students.push(u.id);
  }

  // Bookings: the last 30 days (history for the staff dashboard) and the next 6 days (live games)
  const slotTaken = new Set<string>();
  const rankedPast: { gameId: number; sportId: number; dayOffset: number; members: number[] }[] = [];
  const book = async (facility: string, sport: string, dayOffset: number, hour: number, hostId: number, type: GameType, memberIds: number[], level: Level | null = null, note: string | null = null, cancelled = false, ranked = false, newcomersWelcome = false) => {
    const f = facilities[facility];
    const key = `${f.id}-${dayOffset}-${hour}`;
    if (slotTaken.has(key)) return null;
    if (!cancelled) slotTaken.add(key);
    const capacity = sports[sport].playersPerGame;
    const members = [...new Set([hostId, ...memberIds])].slice(0, capacity);
    return prisma.booking.create({
      data: {
        facilityId: f.id, sportId: sports[sport].id, hostId, date: day(dayOffset), startHour: hour,
        price: f.pricePerHour + (hour >= 18 ? f.lightsFee : 0),
        status: cancelled ? "CANCELLED" : "CONFIRMED", refund: cancelled ? f.pricePerHour : null,
        cancelledAt: cancelled ? day(dayOffset - 2) : null,
        game: { create: { type, capacity, level, note, ranked, newcomersWelcome, members: { create: members.map((userId) => ({ userId })) } } },
      },
      include: { game: true },
    }).then((b) => {
      if (ranked && dayOffset < 0 && !cancelled && members.length >= 2) rankedPast.push({ gameId: b.game!.id, sportId: sports[sport].id, dayOffset, members });
      return b;
    });
  };

  const fieldFor: Record<string, string[]> = {
    Padel: ["Padel Court"], Tennis: ["Tennis Court 1", "Tennis Court 2"], Futsal: ["Futsal Court"],
    Basketball: ["Futsal Court"], Football: ["Annex Soccer Field"],
  };
  for (let d = -30; d <= -1; d++) {
    const n = 2 + Math.floor(rand() * 5);
    for (let k = 0; k < n; k++) {
      const sport = pick(sportNames);
      const facility = pick(fieldFor[sport]);
      const hour = sport === "Football" ? pick([18, 19]) : pick([10, 12, 16, 17, 18, 19, 20, 21]);
      const cap = sports[sport].playersPerGame;
      const others = Array.from({ length: cap }, () => pick(students)).slice(0, Math.max(1, Math.floor(cap * (0.5 + rand() * 0.5))) - 1);
      const type: GameType = rand() < 0.6 ? "MIXED" : "PRIVATE";
      await book(facility, sport, d, hour, pick(students), type, others, null, null, rand() < 0.1, sport !== "Football" && rand() < 0.55, type === "MIXED" && rand() < 0.3);
    }
  }
  // persona history: Sara has played padel with Omar before
  await book("Padel Court", "Padel", -6, 19, users["Sara Benali"].id, "MIXED", [users["Omar Idrissi"].id, users["Lina Chraibi"].id, users["Ilias Mouraba"].id]);

  // Ranked history: replay the past ranked games in date order and update Elo ratings
  rankedPast.sort((a, b) => a.dayOffset - b.dayOffset);
  const ratingKey = (u: number, s: number) => `${u}-${s}`;
  const ratings = new Map<string, { rating: number; games: number; wins: number }>();
  const get = (u: number, s: number) => ratings.get(ratingKey(u, s)) ?? { rating: 1000, games: 0, wins: 0 };
  for (const g of rankedPast) {
    const teamA = g.members.filter((_, i) => i % 2 === 0);
    const teamB = g.members.filter((_, i) => i % 2 === 1);
    const r = rand();
    const outcome: Outcome = r < 0.45 ? "TEAM_A" : r < 0.9 ? "TEAM_B" : "DRAW";
    const delta = teamDelta(average(teamA.map((u) => get(u, g.sportId).rating)), average(teamB.map((u) => get(u, g.sportId).rating)), outcome);
    for (const u of g.members) {
      const inA = teamA.includes(u);
      const cur = get(u, g.sportId);
      ratings.set(ratingKey(u, g.sportId), { rating: cur.rating + (inA ? delta : -delta), games: cur.games + 1, wins: cur.wins + (outcome === (inA ? "TEAM_A" : "TEAM_B") ? 1 : 0) });
      await prisma.gameMember.update({ where: { gameId_userId: { gameId: g.gameId, userId: u } }, data: { team: inA ? "A" : "B" } });
    }
    const pts = () => Math.floor(rand() * 7);
    await prisma.gameResult.create({ data: { gameId: g.gameId, outcome, scoreA: outcome === "DRAW" ? 3 : outcome === "TEAM_A" ? 6 : pts() % 5, scoreB: outcome === "DRAW" ? 3 : outcome === "TEAM_B" ? 6 : pts() % 5 } });
  }
  await prisma.rating.createMany({
    data: [...ratings.entries()].map(([k, v]) => { const [userId, sportId] = k.split("-").map(Number); return { userId, sportId, ...v }; }),
  });

  // Upcoming open games for the match board: [facility, sport, day, hour, host, named players, level, note, ranked, newcomers welcome]
  const upcoming: [string, string, number, number, string, string[], Level | null, string | null, boolean, boolean][] = [
    ["Padel Court", "Padel", 0, 21, "Omar Idrissi", ["Yasmine Tazi"], "INTERMEDIATE", "Friendly doubles, rackets available", false, true],
    ["Padel Court", "Padel", 1, 19, "Ilias Mouraba", [], "INTERMEDIATE", "Ranked doubles", true, false],
    ["Tennis Court 1", "Tennis", 1, 17, "Yasmine Tazi", [], "ADVANCED", "Looking for a doubles partner", true, false],
    ["Tennis Court 2", "Tennis", 2, 18, "Lukas Novak", [], "BEGINNER", "New to tennis, all welcome!", false, true],
    ["Futsal Court", "Futsal", 1, 21, "Mehdi Alaoui", [], null, "5 vs 5, bring a dark and a light shirt", false, true],
    ["Futsal Court", "Basketball", 2, 17, "Ilias Mouraba", [], "INTERMEDIATE", "3x3 then full court", true, false],
    ["Annex Soccer Field", "Football", 5, 19, "Mehdi Alaoui", [], "ADVANCED", "Weekend match, 7 a side", false, false],
    ["Padel Court", "Padel", 3, 20, "Yasmine Tazi", ["Omar Idrissi"], null, null, true, false],
    ["Tennis Court 1", "Tennis", 4, 18, "Omar Idrissi", [], "INTERMEDIATE", null, false, true],
    ["Padel Court", "Padel", 1, 20, "Sara Benali", ["Lina Chraibi"], "INTERMEDIATE", "Doubles after class, all levels welcome", false, true],
  ];
  for (const [facility, sport, d, hour, host, named, level, note, ranked, social] of upcoming) {
    const cap = sports[sport].playersPerGame;
    const extra = Array.from({ length: Math.max(0, Math.floor(cap / 2) - 1 - named.length) }, () => pick(students.slice(7)));
    await book(facility, sport, d, hour, users[host].id, "MIXED", [...named.map((n) => users[n].id), ...extra], level, note, false, ranked, social);
  }
  // a private game and a club session
  await book("Tennis Court 2", "Tennis", 3, 17, users["Yasmine Tazi"].id, "PRIVATE", [users["Omar Idrissi"].id]);
  await book("Futsal Court", "Futsal", 6, 19, users["Mehdi Alaoui"].id, "CLUB", students.slice(10, 16), "ADVANCED", "Club session");

  // a closure, and a few notifications so the inbox is not empty
  await prisma.slotBlock.create({ data: { facilityId: facilities["Tennis Court 2"].id, date: day(2), startHour: 10, reason: "Net repair" } });
  await prisma.notification.createMany({
    data: [
      { userId: users["Sara Benali"].id, type: "welcome", text: "Welcome to PlayConnect! Set your sports and free hours in Profile to get better suggestions." },
      { userId: users["Mehdi Alaoui"].id, type: "welcome", text: "Tip: make your club sessions CLUB games and invite your players." },
    ],
  });

  const [u, b] = await Promise.all([prisma.user.count(), prisma.booking.count()]);
  console.log(`Seeded ${u} users and ${b} bookings. Demo password for every account: ${DEMO_PASSWORD}`);
}

main()
  .catch((e) => { console.error(e); process.exit(1); })
  .finally(() => prisma.$disconnect());
