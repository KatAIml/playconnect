import { useState, type FormEvent } from "react";
import { Link, useNavigate } from "react-router-dom";
import { api, session, type BoardGame } from "../lib/api";
import { useAsync } from "../lib/useAsync";
import { dayLabel, hourLabel, levelLabel } from "../lib/format";
import { GameCard } from "../components/GameCard";

interface MyBooking { bookingId: number; status: string; date: string; startHour: number; facility: { name: string }; sport: { name: string }; isHost: boolean; game: { id: number; filled: number; capacity: number } | null }
interface SearchResult {
  source: "claude" | "rules";
  filters: { sport: string | null; level: string | null; date: string | null; afterHour: number | null; beforeHour: number | null };
  games: BoardGame[];
  freeSlots: { facilityId: number; facility: string; date: string; hour: number; price: number }[];
}

const EXAMPLES = ["padel tonight after 7, intermediate", "tennis tomorrow morning for a beginner", "foot ce soir"];

export default function HomePage() {
  const nav = useNavigate();
  const user = session.user()!;
  const meta = useAsync(() => api<{ today: string }>("/facilities"));
  const board = useAsync(() => api<BoardGame[]>("/games/board"));
  const social = useAsync(() => api<BoardGame[]>("/games/board?view=social"));
  const soon = useAsync(() => api<BoardGame[]>("/games/board?view=soon"));
  const mine = useAsync(() => api<MyBooking[]>("/me/bookings"));
  const today = meta.data?.today;
  const next = mine.data
    ?.filter((b) => b.status === "CONFIRMED" && today && (b.date > today || b.date === today))
    .sort((a, b) => a.date.localeCompare(b.date) || a.startHour - b.startHour)[0];

  // don't show the same lobby twice on the home page
  const soonIds = new Set(soon.data?.slice(0, 2).map((g) => g.id));
  const socialOnly = social.data?.filter((g) => !soonIds.has(g.id)) ?? [];

  const [query, setQuery] = useState("");
  const [result, setResult] = useState<SearchResult | null>(null);
  const [searching, setSearching] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function search(e?: FormEvent, q = query) {
    e?.preventDefault();
    if (!q.trim()) return;
    setSearching(true);
    setError(null);
    try { setResult(await api<SearchResult>("/assistant/search", { body: { query: q } })); }
    catch (err) { setError((err as Error).message); }
    finally { setSearching(false); }
  }

  return (
    <main className="page">
      <div>
        <p className="muted">Good to see you,</p>
        <h1>{user.name}</h1>
      </div>

      {next ? (
        <Link to={next.game ? `/games/${next.game.id}` : "/profile"} className="card hero stack">
          <span className="muted">Your next game</span>
          <h2>{next.sport.name} · {next.facility.name}</h2>
          <div className="row between">
            <span>{dayLabel(next.date, today)} at {hourLabel(next.startHour)}</span>
            {next.game && <span className="chip orange">{next.game.filled}/{next.game.capacity} players</span>}
          </div>
        </Link>
      ) : (
        <div className="card hero stack">
          <h2>No game planned yet</h2>
          <p className="muted">Book a court in three taps, or join an open game below.</p>
          <button className="btn orange" onClick={() => nav("/book")}>Book a court</button>
        </div>
      )}

      <section className="card ai-box" aria-labelledby="ask">
        <h2 id="ask">What do you want to play?</h2>
        <p className="muted">Ask in your own words. The assistant finds open games and free courts.</p>
        <form className="row" onSubmit={search}>
          <label className="visually-hidden" htmlFor="q">Your request</label>
          <input id="q" placeholder="e.g. padel tonight after 7, intermediate" value={query} onChange={(e) => setQuery(e.target.value)} />
          <button className="btn" disabled={searching}>{searching ? "…" : "Ask"}</button>
        </form>
        {!result && (
          <div className="chips">
            {EXAMPLES.map((ex) => <button key={ex} className="chip gray" onClick={() => { setQuery(ex); search(undefined, ex); }}>{ex}</button>)}
          </div>
        )}
        {error && <div className="notice error">{error}</div>}
        {result && (
          <div className="stack">
            <div className="chips">
              {result.filters.sport && <span className="chip">{result.filters.sport}</span>}
              {result.filters.level && <span className="chip">{levelLabel(result.filters.level as "BEGINNER")}</span>}
              {result.filters.date && <span className="chip">{dayLabel(result.filters.date, today)}</span>}
              {result.filters.afterHour != null && <span className="chip">from {hourLabel(result.filters.afterHour)}</span>}
              {result.filters.beforeHour != null && <span className="chip">until {hourLabel(result.filters.beforeHour)}</span>}
            </div>
            <span className="source">Understood by {result.source === "claude" ? "Claude (AI)" : "the built-in parser"}</span>
            {result.games.length > 0 && <h3>Open games</h3>}
            {result.games.slice(0, 3).map((g) => <GameCard key={g.id} game={g} today={today} />)}
            {result.freeSlots.length > 0 && <h3>Free courts</h3>}
            <div className="chips">
              {result.freeSlots.map((s) => (
                <Link key={`${s.facilityId}-${s.hour}`} className="chip orange" to={`/book?facility=${s.facilityId}&date=${s.date}&hour=${s.hour}`}>
                  {s.facility} · {dayLabel(s.date, today)} {hourLabel(s.hour)} · {s.price} MAD
                </Link>
              ))}
            </div>
            {result.games.length === 0 && result.freeSlots.length === 0 && <p className="muted">Nothing matches. Try another time or sport.</p>}
          </div>
        )}
      </section>

      {soon.data && soon.data.length > 0 && (
        <section className="stack">
          <div className="section-title"><h2>Short of players today</h2><Link to="/games">See all</Link></div>
          {soon.data.slice(0, 2).map((g) => <GameCard key={g.id} game={g} today={today} />)}
        </section>
      )}

      {socialOnly.length > 0 && (
        <section className="stack">
          <div className="section-title"><h2>👋 Meet new people</h2><Link to="/games">More lobbies</Link></div>
          <p className="muted">Open lobbies where everyone is welcome. Perfect for your first semester.</p>
          {socialOnly.slice(0, 2).map((g) => <GameCard key={g.id} game={g} today={today} />)}
        </section>
      )}

      <section className="stack">
        <div className="section-title"><h2>Suggested for you</h2><Link to="/games">See all</Link></div>
        {board.loading && <p className="muted">Loading…</p>}
        {board.data?.length === 0 && <div className="card empty-state">No open games right now. Be the first: book a Mixed game!</div>}
        {board.data?.slice(0, 3).map((g) => <GameCard key={g.id} game={g} today={today} />)}
      </section>
    </main>
  );
}
