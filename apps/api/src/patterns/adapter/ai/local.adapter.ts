import { addDays } from "../../../domain/time.js";
import { SPORTS, type Assistant, type InviteContext, type SearchContext, type SearchFilters } from "./assistant.js";

const SPORT_WORDS: Record<string, (typeof SPORTS)[number]> = {
  padel: "Padel", tennis: "Tennis", futsal: "Futsal", basket: "Basketball", basketball: "Basketball",
  football: "Football", foot: "Football", soccer: "Football", "kora": "Football",
};
const WEEKDAYS = ["sunday", "monday", "tuesday", "wednesday", "thursday", "friday", "saturday"];

/**
 * Simulated AI assistant: understands short requests in English, French and Darija
 * ("padel tonight after 7", "foot ce soir", "tennis ghedda") with keyword and pattern
 * rules. Runs on our server: no external API, no key, no personal data sent anywhere.
 */
export class LocalAssistant implements Assistant {
  readonly name = "local";

  async parseSearch(query: string, ctx: SearchContext): Promise<SearchFilters> {
    const q = query.toLowerCase();
    const f: SearchFilters = { sport: null, level: null, date: null, afterHour: null, beforeHour: null };

    for (const [word, sport] of Object.entries(SPORT_WORDS)) {
      if (new RegExp(`\\b${word}\\b`).test(q)) { f.sport = sport; break; }
    }
    if (/\b(beginner|débutant|debutant|new)\b/.test(q)) f.level = "BEGINNER";
    else if (/\b(intermediate|intermédiaire|intermediaire|medium)\b/.test(q)) f.level = "INTERMEDIATE";
    else if (/\b(advanced|avancé|avance|expert|pro)\b/.test(q)) f.level = "ADVANCED";

    if (/\b(today|tonight|ce soir|aujourd'hui|lyoum)\b/.test(q)) f.date = ctx.today;
    else if (/\b(tomorrow|demain|ghedda)\b/.test(q)) f.date = addDays(ctx.today, 1);
    else {
      const todayIdx = WEEKDAYS.indexOf(ctx.weekday.toLowerCase());
      const idx = WEEKDAYS.findIndex((d) => q.includes(d));
      if (idx >= 0 && todayIdx >= 0) f.date = addDays(ctx.today, (idx - todayIdx + 7) % 7);
    }

    const after = q.match(/\b(?:after|from|après|apres|>)\s*(\d{1,2})\s*(pm|h|:00)?/);
    if (after) f.afterHour = toHour(Number(after[1]), after[2]);
    const before = q.match(/\b(?:before|until|avant|<)\s*(\d{1,2})\s*(pm|h|:00)?/);
    if (before) f.beforeHour = toHour(Number(before[1]), before[2]);
    const at = !after && !before ? q.match(/\bat\s*(\d{1,2})\s*(pm|h|:00)?/) : null;
    if (at) f.afterHour = f.beforeHour = toHour(Number(at[1]), at[2]);
    if (f.afterHour === null && /\b(tonight|evening|soir)\b/.test(q)) f.afterHour = 18;
    if (f.afterHour === null && /\bafter class\b/.test(q)) f.afterHour = 17;
    return f;
  }

  async inviteMessage(c: InviteContext): Promise<string> {
    const left = c.capacity - c.filled;
    return `Hi! ${c.hostName.split(" ")[0]} here. We're playing ${c.sport} at ${c.facility} on ${c.date} at ${c.hour}:00 ` +
      `and need ${left} more player${left === 1 ? "" : "s"}${c.level ? ` (${c.level.toLowerCase()} level)` : ""}. Want to join?`;
  }
}

function toHour(n: number, suffix?: string) {
  let h = n;
  if (suffix === "pm" && h < 12) h += 12;
  else if (!suffix && h >= 1 && h <= 11) h += 12; // "after 7" for a game means 19:00
  return h >= 0 && h <= 23 ? h : null;
}
