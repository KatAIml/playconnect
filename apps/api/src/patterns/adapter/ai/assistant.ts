/**
 * The smart-search assistant behind one interface (the Adapter "target").
 *
 * The demo runs a local, simulated assistant (LocalAssistant, in local.adapter.ts):
 * keyword and pattern rules in English, French and Darija, no external service,
 * no API key, no student data leaving the server. A hosted language model could be
 * plugged in later as another adapter of this same interface (see README, Future work).
 */
export const SPORTS = ["Padel", "Tennis", "Futsal", "Basketball", "Football"] as const;
export const LEVELS = ["BEGINNER", "INTERMEDIATE", "ADVANCED"] as const;

export interface SearchFilters {
  sport: (typeof SPORTS)[number] | null;
  level: (typeof LEVELS)[number] | null;
  date: string | null; // YYYY-MM-DD
  afterHour: number | null; // earliest start hour
  beforeHour: number | null; // latest start hour
}

export interface SearchContext {
  today: string; // YYYY-MM-DD
  weekday: string; // e.g. "Monday"
}

export interface InviteContext {
  hostName: string;
  sport: string;
  facility: string;
  date: string;
  hour: number;
  filled: number;
  capacity: number;
  level: string | null;
}

export interface Assistant {
  readonly name: string;
  parseSearch(query: string, ctx: SearchContext): Promise<SearchFilters>;
  inviteMessage(ctx: InviteContext): Promise<string>;
}

