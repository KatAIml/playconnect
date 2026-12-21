import { useEffect, useState } from "react";
import { api, type Sport } from "../lib/api";
import { useAsync } from "../lib/useAsync";

interface Board {
  sport: Sport;
  ranked: { rank: number; id: number; name: string; rating: number; games: number; wins: number; newToAui: boolean }[];
  me: { rank: number; rating: number; games: number; wins: number } | null;
  mostActive: { id: number; name: string; games: number; newToAui: boolean }[];
  mostSocial: { id: number; name: string; teammates: number; newToAui: boolean }[];
}

const medal = (rank: number) => (rank === 1 ? "🥇" : rank === 2 ? "🥈" : rank === 3 ? "🥉" : rank);

/** Ranked ratings per sport, plus the most active and most social players of the last 30 days. */
export default function LeaderboardPage() {
  const sports = useAsync(() => api<Sport[]>("/sports"));
  const [sportId, setSportId] = useState<number | null>(null);
  const [tab, setTab] = useState<"ranked" | "active" | "social">("ranked");
  useEffect(() => { if (!sportId && sports.data?.length) setSportId(sports.data.find((s) => s.name === "Padel")?.id ?? sports.data[0].id); }, [sports.data, sportId]);
  const board = useAsync(() => (sportId ? api<Board>(`/leaderboard?sportId=${sportId}`) : Promise.resolve(null)), [sportId]);
  const b = board.data;

  return (
    <main className="page">
      <h1>🏆 Leaderboard</h1>
      <div className="scroll-x">
        {sports.data?.map((s) => <button key={s.id} className={`chip ${sportId === s.id ? "active" : ""}`} onClick={() => setSportId(s.id)}>{s.name}</button>)}
      </div>
      {b?.me && (
        <div className="card hero row between">
          <span>You are <b>#{b.me.rank}</b> in {b.sport.name}</span>
          <span className="chip orange">{b.me.rating} · {b.me.wins}W/{b.me.games}</span>
        </div>
      )}
      <div className="tabs" style={{ gridTemplateColumns: "repeat(3, 1fr)" }} role="tablist">
        {([["ranked", "Rating"], ["active", "Most active"], ["social", "Most social"]] as const).map(([v, label]) => (
          <button key={v} role="tab" aria-selected={tab === v} className={tab === v ? "active" : ""} onClick={() => setTab(v)}>{label}</button>
        ))}
      </div>
      <p className="muted">
        {tab === "ranked" && "Elo rating from ranked games. Everyone starts at 1000."}
        {tab === "active" && "Games played in the last 30 days."}
        {tab === "social" && "Different people played with in the last 30 days."}
      </p>
      <section className="card stack">
        {board.loading && <p className="muted">Loading…</p>}
        {tab === "ranked" && b?.ranked.length === 0 && <p className="muted">No ranked games yet in this sport. Book a ranked game to start!</p>}
        {tab === "ranked" && b?.ranked.map((r) => (
          <div key={r.id} className="row">
            <span className="rank">{medal(r.rank)}</span>
            <span style={{ flex: 1 }}>{r.name}{r.newToAui && <span className="muted"> · new</span>}</span>
            <span className="muted">{r.wins}W/{r.games}</span>
            <b style={{ width: 48, textAlign: "right" }}>{r.rating}</b>
          </div>
        ))}
        {tab === "active" && b?.mostActive.map((r, i) => (
          <div key={r.id} className="row">
            <span className="rank">{medal(i + 1)}</span><span style={{ flex: 1 }}>{r.name}</span><b>{r.games} games</b>
          </div>
        ))}
        {tab === "social" && b?.mostSocial.map((r, i) => (
          <div key={r.id} className="row">
            <span className="rank">{medal(i + 1)}</span><span style={{ flex: 1 }}>{r.name}{r.newToAui && <span className="muted"> · new</span>}</span><b>{r.teammates} people</b>
          </div>
        ))}
        {tab !== "ranked" && b && (tab === "active" ? b.mostActive : b.mostSocial).length === 0 && <p className="muted">No games in the last 30 days.</p>}
      </section>
    </main>
  );
}
