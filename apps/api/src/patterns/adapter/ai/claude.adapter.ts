import Anthropic from "@anthropic-ai/sdk";
import { zodOutputFormat } from "@anthropic-ai/sdk/helpers/zod";
import * as z from "zod/v4";
import { LEVELS, SPORTS, type Assistant, type InviteContext, type SearchContext, type SearchFilters } from "./assistant.js";

const FiltersSchema = z.object({
  sport: z.enum(SPORTS).nullable(),
  level: z.enum(LEVELS).nullable(),
  date: z.string().nullable().describe("YYYY-MM-DD, or null if the student gave no day"),
  afterHour: z.number().int().nullable().describe("earliest start hour, 0-23"),
  beforeHour: z.number().int().nullable().describe("latest start hour, 0-23"),
});

const InviteSchema = z.object({ message: z.string() });

const SEARCH_SYSTEM = `You turn a university student's request for a sports game into search filters for PlayConnect, the AUI (Ifrane, Morocco) field booking app.
Sports offered: ${SPORTS.join(", ")}. Levels: ${LEVELS.join(", ")}.
Students may write in English, French or Darija. "tonight" or "this evening" means from 18:00. "after class" means from 17:00. "morning" means 8 to 12.
Leave a field null when the request does not say it. Never guess a sport that was not mentioned.`;

/** Adapter: our Assistant interface -> Anthropic Messages API with structured outputs. */
export class ClaudeAssistantAdapter implements Assistant {
  readonly name = "claude" as const;
  private client: Anthropic;

  constructor(apiKey: string, private model: string) {
    this.client = new Anthropic({ apiKey, timeout: 15_000, maxRetries: 1 });
  }

  async parseSearch(query: string, ctx: SearchContext): Promise<SearchFilters> {
    const response = await this.client.messages.parse({
      model: this.model,
      max_tokens: 1024,
      output_config: { effort: "low", format: zodOutputFormat(FiltersSchema) },
      system: SEARCH_SYSTEM,
      messages: [{ role: "user", content: `Today is ${ctx.weekday} ${ctx.today}.\nRequest: ${query.slice(0, 300)}` }],
    });
    if (response.stop_reason === "refusal" || !response.parsed_output) {
      throw new Error(`no structured output (stop_reason ${response.stop_reason})`);
    }
    const f = response.parsed_output;
    return {
      ...f,
      afterHour: validHour(f.afterHour),
      beforeHour: validHour(f.beforeHour),
      date: f.date && /^\d{4}-\d{2}-\d{2}$/.test(f.date) ? f.date : null,
    };
  }

  async inviteMessage(ctx: InviteContext): Promise<string> {
    // Only game facts are sent: no personal data about other players (NFR-12, Law 09-08).
    const response = await this.client.messages.parse({
      model: this.model,
      max_tokens: 1024,
      output_config: { effort: "low", format: zodOutputFormat(InviteSchema) },
      system: "You write one short, friendly invitation (max 35 words) that a student sends to another student to join a sports game on campus. Plain text, no hashtags, at most one emoji.",
      messages: [{
        role: "user",
        content: `Host first name: ${ctx.hostName.split(" ")[0]}. Sport: ${ctx.sport}. Place: ${ctx.facility}. Date: ${ctx.date} at ${ctx.hour}:00. Players: ${ctx.filled}/${ctx.capacity}.${ctx.level ? ` Level: ${ctx.level.toLowerCase()}.` : ""}`,
      }],
    });
    if (response.stop_reason === "refusal" || !response.parsed_output) {
      throw new Error(`no structured output (stop_reason ${response.stop_reason})`);
    }
    return response.parsed_output.message.trim();
  }
}

function validHour(h: number | null) {
  return h !== null && h >= 0 && h <= 23 ? h : null;
}
