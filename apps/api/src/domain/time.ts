import { env } from "../config/env.js";

/** Dates are handled as "YYYY-MM-DD" strings in AUI's time zone (Ifrane). */
export type DateStr = string;

const parts = (d: Date) => {
  const f = new Intl.DateTimeFormat("en-CA", {
    timeZone: env.timeZone, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", hour12: false,
  }).formatToParts(d);
  const get = (t: string) => f.find((p) => p.type === t)!.value;
  return { date: `${get("year")}-${get("month")}-${get("day")}`, hour: Number(get("hour")) % 24 };
};

export const today = (now = new Date()): DateStr => parts(now).date;
export const currentHour = (now = new Date()): number => parts(now).hour;

export const isDateStr = (s: string) => /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(Date.parse(s));

/** Stored as a UTC midnight Date in the @db.Date column. */
export const toDbDate = (d: DateStr) => new Date(`${d}T00:00:00.000Z`);
export const fromDbDate = (d: Date): DateStr => d.toISOString().slice(0, 10);

export const addDays = (d: DateStr, n: number): DateStr => {
  const x = toDbDate(d);
  x.setUTCDate(x.getUTCDate() + n);
  return fromDbDate(x);
};

export const daysBetween = (a: DateStr, b: DateStr) =>
  Math.round((toDbDate(b).getTime() - toDbDate(a).getTime()) / 86_400_000);

/** 0 = Sunday ... 6 = Saturday */
export const weekday = (d: DateStr) => toDbDate(d).getUTCDay();

/** Monday of the week that contains d (the weekly cap counts Monday to Sunday). */
export const weekStart = (d: DateStr) => addDays(d, -((weekday(d) + 6) % 7));

/** Hours from "now" until the start of a slot (can be negative). */
export const hoursUntil = (d: DateStr, startHour: number, now = new Date()) =>
  daysBetween(today(now), d) * 24 + startHour - currentHour(now) - now.getUTCMinutes() / 60;
