/** Thin client for the PlayConnect REST API. The token lives in localStorage. */
export interface SessionUser { id: number; role: "STUDENT" | "STAFF"; name: string; email: string }

const TOKEN = "pc.token";
const USER = "pc.user";

export const session = {
  token: () => localStorage.getItem(TOKEN),
  user: (): SessionUser | null => {
    const raw = localStorage.getItem(USER);
    return raw ? (JSON.parse(raw) as SessionUser) : null;
  },
  save(token: string, user: SessionUser) {
    localStorage.setItem(TOKEN, token);
    localStorage.setItem(USER, JSON.stringify(user));
  },
  clear() {
    localStorage.removeItem(TOKEN);
    localStorage.removeItem(USER);
  },
};

export class ApiError extends Error {
  constructor(public status: number, message: string) { super(message); }
}

export async function api<T = unknown>(path: string, opts: { method?: string; body?: unknown } = {}): Promise<T> {
  const token = session.token();
  const res = await fetch(`/api${path}`, {
    method: opts.method ?? (opts.body !== undefined ? "POST" : "GET"),
    headers: {
      ...(opts.body !== undefined ? { "content-type": "application/json" } : {}),
      ...(token ? { authorization: `Bearer ${token}` } : {}),
    },
    body: opts.body !== undefined ? JSON.stringify(opts.body) : undefined,
  });
  const data = await res.json().catch(() => ({}));
  if (res.status === 401 && token) {
    session.clear();
    window.location.href = "/login";
  }
  if (!res.ok) throw new ApiError(res.status, data.error ?? "Request failed");
  return data as T;
}

// ---- shared types (mirror the API's JSON) ----
export type Level = "BEGINNER" | "INTERMEDIATE" | "ADVANCED";
export type GameType = "PRIVATE" | "MIXED" | "CLUB";

export interface Sport { id: number; name: string; playersPerGame: number }
export interface Facility {
  id: number; name: string; kind: string; openHour: number; closeHour: number;
  pricePerHour: number; lightsFee: number; lightsFrom: number; sports: Sport[];
}
export interface GameSummary {
  id: number; bookingId: number; type: GameType; status: string;
  sport: { id: number; name: string }; facility: { id: number; name: string }; host: { id: number; name: string };
  date: string; startHour: number; capacity: number; filled: number; level: Level | null; note: string | null;
  members: { id: number; name: string; level?: Level | null }[];
  ranked: boolean; newcomersWelcome: boolean;
}
export interface Match { score: number; reasons: string[] }
export interface BoardGame extends GameSummary { match: Match; myRequest: string | null; startsInHours: number }
export interface Slot {
  hour: number; state: "FREE" | "BOOKED" | "TEAM" | "CLOSED" | "PAST"; price: number; label?: string;
  game?: { id: number; type: GameType; sport: string; filled: number; capacity: number; host: string; mine: boolean };
}
