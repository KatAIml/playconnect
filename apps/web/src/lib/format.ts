import type { Level } from "./api";

const DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
export const WEEKDAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

export function dayLabel(date: string, today?: string) {
  if (today && date === today) return "Today";
  if (today) {
    const t = new Date(`${today}T00:00:00Z`);
    t.setUTCDate(t.getUTCDate() + 1);
    if (t.toISOString().slice(0, 10) === date) return "Tomorrow";
  }
  const d = new Date(`${date}T00:00:00Z`);
  return `${DAYS[d.getUTCDay()]} ${d.getUTCDate()}/${d.getUTCMonth() + 1}`;
}

export const hourLabel = (h: number) => `${String(h).padStart(2, "0")}:00`;
export const levelLabel = (l: Level | null | undefined) => (l ? l[0] + l.slice(1).toLowerCase() : "Any level");
export const typeLabel = (t: string) => ({ PRIVATE: "Private", MIXED: "Mixed", CLUB: "Club" })[t] ?? t;

export function addDays(date: string, n: number) {
  const d = new Date(`${date}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

export const initials = (name: string) => name.split(" ").map((p) => p[0]).slice(0, 2).join("").toUpperCase();
