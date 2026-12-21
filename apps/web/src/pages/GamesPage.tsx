import { useCallback, useState } from "react";
import { Link } from "react-router-dom";
import { api, type BoardGame, type Level, type Sport } from "../lib/api";
import { useAsync } from "../lib/useAsync";
import { useRealtime } from "../lib/realtime";
import { addDays, dayLabel } from "../lib/format";
import { GameCard } from "../components/GameCard";
import { useToast } from "../components/Toast";

/** W07 Match board: open Mixed games, ranked for me (FR-12 to FR-15). */
export default function GamesPage() {
  const toast = useToast();
  const meta = useAsync(() => api<{ today: string }>("/facilities"));
  const sports = useAsync(() => api<Sport[]>("/sports"));
  const [sportId, setSportId] = useState<number | null>(null);
  const [date, setDate] = useState<string | null>(null);
  const [level, setLevel] = useState<Level | "">("");
  const [view, setView] = useState<"foryou" | "soon" | "social" | "ranked">("foryou");
  const qs = new URLSearchParams({ view });
  if (sportId) qs.set("sportId", String(sportId));
  if (date) qs.set("date", date);
  if (level) qs.set("level", level);
  const board = useAsync(() => api<BoardGame[]>(`/games/board?${qs}`), [sportId, date, level, view]);
  useRealtime("game:changed", useCallback(() => board.reload(), [board.reload]));

  async function join(g: BoardGame) {
    try {
      await api(`/games/${g.id}/requests`, { body: { message: null } });
      toast(`Request sent to ${g.host.name.split(" ")[0]}`);
      board.reload();
    } catch (e) { toast((e as Error).message); }
  }

  const today = meta.data?.today;
  return (
    <main className="page">
      <div className="row between"><h1>Open games</h1><Link className="link" to="/leaderboard">🏆 Leaderboard</Link></div>
      <div className="tabs" role="tablist" aria-label="Which games">
        {([["foryou", "For you"], ["soon", "Need players"], ["social", "Meet people"], ["ranked", "Ranked"]] as const).map(([v, label]) => (
          <button key={v} role="tab" aria-selected={view === v} className={view === v ? "active" : ""} onClick={() => setView(v)}>{label}</button>
        ))}
      </div>
      <p className="muted">
        {view === "foryou" && "Sorted by how well each game fits your sports, level and free hours. We never use gender, nationality or ethnicity."}
        {view === "soon" && "Games in the next 24 hours that are still short of players. Jump in!"}
        {view === "social" && "Open lobbies where everyone is welcome: the easiest way to meet new people, especially in your first semester."}
        {view === "ranked" && "Ranked lobbies: the result changes your rating, and we match you with players of a similar rating."}
      </p>
      <div className="stack">
        <div className="scroll-x">
          <button className={`chip ${!sportId ? "active" : ""}`} onClick={() => setSportId(null)}>All sports</button>
          {sports.data?.map((s) => <button key={s.id} className={`chip ${sportId === s.id ? "active" : ""}`} onClick={() => setSportId(s.id)}>{s.name}</button>)}
        </div>
        {today && (
          <div className="scroll-x">
            <button className={`chip ${!date ? "active" : ""}`} onClick={() => setDate(null)}>Any day</button>
            {Array.from({ length: 7 }, (_, i) => addDays(today, i)).map((d) => (
              <button key={d} className={`chip ${date === d ? "active" : ""}`} onClick={() => setDate(d)}>{dayLabel(d, today)}</button>
            ))}
          </div>
        )}
        <label className="field">Level
          <select value={level} onChange={(e) => setLevel(e.target.value as Level | "")}>
            <option value="">Any level</option><option value="BEGINNER">Beginner</option>
            <option value="INTERMEDIATE">Intermediate</option><option value="ADVANCED">Advanced</option>
          </select>
        </label>
      </div>
      {board.loading && !board.data && <p className="muted">Loading…</p>}
      {board.data?.length === 0 && <div className="card empty-state">No open games match. Try other filters, or book a Mixed game yourself.</div>}
      {board.data?.map((g) => (
        <GameCard key={g.id} game={g} today={today} action={
          g.myRequest === "PENDING" ? <span className="chip orange">Request sent, waiting for the host</span>
            : g.myRequest === "INVITED" ? <button className="btn orange" onClick={() => join(g)}>Accept invitation</button>
            : g.myRequest === "DECLINED" ? <span className="chip gray">Not this time</span>
            : <button className="btn" onClick={() => join(g)}>Ask to join</button>
        } />
      ))}
    </main>
  );
}
