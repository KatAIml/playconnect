/**
 * DESIGN PATTERN: Adapter (structural) - AI integration
 *
 * Target interface used by our services. The Claude adapter converts it to the
 * Anthropic Messages API (structured outputs). The rule-based adapter needs no
 * network. FallbackAssistant tries Claude first and falls back to the rules,
 * so the app keeps working without an API key or when the API is down.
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

export interface AssistantResult<T> {
  value: T;
  source: "claude" | "rules";
}

export interface Assistant {
  readonly name: "claude" | "rules";
  parseSearch(query: string, ctx: SearchContext): Promise<SearchFilters>;
  inviteMessage(ctx: InviteContext): Promise<string>;
}

export class FallbackAssistant {
  constructor(private primary: Assistant | null, private fallback: Assistant) {}

  async parseSearch(query: string, ctx: SearchContext): Promise<AssistantResult<SearchFilters>> {
    return this.run((a) => a.parseSearch(query, ctx));
  }

  async inviteMessage(ctx: InviteContext): Promise<AssistantResult<string>> {
    return this.run((a) => a.inviteMessage(ctx));
  }

  private async run<T>(call: (a: Assistant) => Promise<T>): Promise<AssistantResult<T>> {
    if (this.primary) {
      try {
        return { value: await call(this.primary), source: this.primary.name };
      } catch (err) {
        console.warn("AI assistant failed, using the rule-based fallback:", (err as Error).message);
      }
    }
    return { value: await call(this.fallback), source: this.fallback.name };
  }
}
