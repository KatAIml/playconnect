import { useState, type FormEvent } from "react";
import { initials } from "../lib/format";
import { Link, useNavigate } from "react-router-dom";
import { api, session, type BoardGame } from "../lib/api";
import { useAsync } from "../lib/useAsync";
import { dayLabel, hourLabel, levelLabel } from "../lib/format";
import { GameCard } from "../components/GameCard";

interface MyBooking {
  bookingId: number; status: string; date: string; startHour: number; facility: { name: string }; sport: { name: string }; isHost: boolean;
  game: { id: number; filled: number; capacity: number; host: { name: string }; type: string } | null;
}
interface Stats { gamesThisTerm: number; hoursThisTerm: number; peopleMet: number; favourite: { name: string; games: number } | null; bestRating: { sport: string; rating: number } | null }

const greeting = () => { const h = new Date().getHours(); return h < 12 ? "Good morning," : h < 18 ? "Good afternoon," : "Good evening,"; };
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
  const stats = useAsync(() => api<Stats>("/me/stats"));
  const upcoming = mine.data
    ?.filter((b) => b.status === "CONFIRMED" && today && b.date >= today)
    .sort((a, b) => a.date.localeCompare(b.date) || a.startHour - b.startHour) ?? [];
  const [idx, setIdx] = useState(0);
  const next = upcoming[Math.min(idx, Math.max(0, upcoming.length - 1))];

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
      <div className="greeting">
        <p>{greeting()}</p>
        <h1>{user.name.split(" ")[0]}</h1>
      </div>

      <div className="stats">
        <div className="stat"><b>{stats.data?.hoursThisTerm ?? "–"}<small>h</small></b><span>✦ played this term</span></div>
        <div className="stat"><b>{stats.data?.peopleMet ?? "–"}</b><span>people met</span></div>
        <div className="stat">
          {stats.data?.favourite ? (
            <>
              <div className="who"><span className="avatar">{initials(stats.data.favourite.name)}</span>{stats.data.favourite.name.split(" ")[0]}</div>
              <span>favourite teammate</span>
            </>
          ) : stats.data?.bestRating ? (
            <><b>{stats.data.bestRating.rating}</b><span>{stats.data.bestRating.sport} rating</span></>
          ) : (
            <><div className="who">👋 New here</div><span>play to meet people</span></>
          )}
        </div>
      </div>

      {next ? (
        <section className="card upnext">
          <div className="row between">
            <span className="eyebrow">Up next · {dayLabel(next.date, today)}</span>
            <span className="pill-ok">✓ Confirmed</span>
          </div>
          <Link to={next.game ? `/games/${next.game.id}` : "/profile"} className="main">
            <div className="timetile">
              <small>{dayLabel(next.date).split(" ")[0].toUpperCase()}</small>
              <b>{hourLabel(next.startHour)}</b>
            </div>
            <div style={{ minWidth: 0 }}>
              <h2>{next.sport.name}</h2>
              <p className="muted">{next.facility.name} · {hourLabel(next.startHour)}–{hourLabel(next.startHour + 1)} · 1 hour</p>
              {next.game && <p className="muted">{next.game.filled}/{next.game.capacity} players · {next.isHost ? "you host" : `with ${next.game.host.name}`}</p>}
            </div>
          </Link>
          <div className="divider" />
          <div className="row between">
            <div className="row">
              <div className="dots" aria-hidden>{upcoming.slice(0, 6).map((_, i) => <i key={i} className={i === idx ? "on" : ""} />)}</div>
              <span className="muted">{idx + 1} of {upcoming.length}</span>
            </div>
            {upcoming.length > 1
              ? <button className="link" style={{ background: "none", border: 0, cursor: "pointer" }} onClick={() => setIdx((idx + 1) % upcoming.length)}>Next game ›</button>
              : <Link className="link" to="/profile">All bookings ›</Link>}
          </div>
        </section>
      ) : (
        <section className="card upnext">
          <span className="eyebrow">Up next</span>
          <h2>No game planned yet</h2>
          <p className="muted">Book a court in three taps, or jump into an open game below.</p>
        </section>
      )}

      <button className="cta" onClick={() => nav("/book")}>Book a court <span className="arrow">→</span></button>

      <section className="card ai-box" aria-labelledby="ask">
        <div className="row"><span className="spark" aria-hidden>✦</span><div><h2 id="ask">What do you want to play?</h2><p className="muted">Ask in your own words. The assistant finds open games and free courts.</p></div></div>
        <form className="row" onSubmit={search}>
          <label className="visually-hidden" htmlFor="q">Your request</label>
          <input id="q" placeholder="padel tonight after 7, intermediate" value={query} onChange={(e) => setQuery(e.target.value)} />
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
              {result.filters.sport && <span className="chip green">{result.filters.sport}</span>}
              {result.filters.level && <span className="chip green">{levelLabel(result.filters.level as "BEGINNER")}</span>}
              {result.filters.date && <span className="chip green">{dayLabel(result.filters.date, today)}</span>}
              {result.filters.afterHour != null && <span className="chip green">from {hourLabel(result.filters.afterHour)}</span>}
              {result.filters.beforeHour != null && <span className="chip green">until {hourLabel(result.filters.beforeHour)}</span>}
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
          <div className="section-title"><h2>Short of players</h2><Link to="/games">See all</Link></div>
          {soon.data.slice(0, 2).map((g) => <GameCard key={g.id} game={g} today={today} />)}
        </section>
      )}

      {socialOnly.length > 0 && (
        <section className="stack">
          <div className="section-title"><h2>Meet new people</h2><Link to="/games">More lobbies</Link></div>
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
