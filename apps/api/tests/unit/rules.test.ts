import { describe, expect, it } from "vitest";
import { bookingsLeft, slotState, withinBookingWindow } from "../../src/domain/rules.js";
import { addDays, weekStart, weekday } from "../../src/domain/time.js";

describe("weekly cap (FR-08), BVA around cap = 2", () => {
  it.each([[0, 2], [1, 1], [2, 0], [3, 0]])("%i booked -> %i left", (booked, left) => {
    expect(bookingsLeft(booked, 2)).toBe(left);
  });
});

describe("booking window, BVA around 0 and maxDaysAhead = 7", () => {
  const base = { date: "", today: "" , maxDaysAhead: 7 };
  it.each([[-1, false], [0, true], [1, true], [6, true], [7, true], [8, false]])("%i days ahead -> %s", (daysAhead, ok) => {
    expect(withinBookingWindow({ ...base, daysAhead })).toBe(ok);
  });
});

describe("slot state priority (availability is computed, not typed)", () => {
  const free = { hour: 18, isPast: false, booked: false };
  it("free slot", () => expect(slotState(free)).toBe("FREE"));
  it("booked slot", () => expect(slotState({ ...free, booked: true })).toBe("BOOKED"));
  it("team period beats booking", () => expect(slotState({ ...free, booked: true, teamLabel: "Team" })).toBe("TEAM"));
  it("staff closure beats team period", () => expect(slotState({ ...free, teamLabel: "Team", blockReason: "Repair" })).toBe("CLOSED"));
  it("past beats everything", () => expect(slotState({ ...free, isPast: true, blockReason: "x" })).toBe("PAST"));
});

describe("dates", () => {
  it("weeks start on Monday", () => {
    expect(weekStart("2026-12-21")).toBe("2026-12-21"); // Monday
    expect(weekStart("2026-12-27")).toBe("2026-12-21"); // Sunday
    expect(weekStart("2026-12-28")).toBe("2026-12-28");
  });
  it("adds days across months", () => {
    expect(addDays("2026-12-31", 1)).toBe("2027-01-01");
    expect(weekday("2027-01-01")).toBe(5);
  });
});
