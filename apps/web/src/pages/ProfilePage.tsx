import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { api, session, type Level, type Sport } from "../lib/api";
import { useAsync } from "../lib/useAsync";
import { dayLabel, hourLabel, WEEKDAYS } from "../lib/format";
import { useToast } from "../components/Toast";
import { resetSocket } from "../lib/realtime";

interface Me {
  id: number; name: string; email: string; bio: string | null;
  interests: { sportId: number; level: Level; sport: { name: string } }[];
  availability: { weekday: number; startHour: number; endHour: number }[];
  quota: { weeklyCap: number; left: number };
  newToAui: boolean;
  ratings: { sportId: number; rating: number; games: number; wins: number; sport: { name: string } }[];
}
interface MyBooking { bookingId: number; status: string; price: number; refund: number | null; isHost: boolean; date: string; startHour: number; facility: { name: string }; sport: { name: string }; game: { id: number; filled: number; capacity: number } | null }

/** W02 Profile setup + W11 My bookings */
export default function ProfilePage() {
  const nav = useNavigate();
  const toast = useToast();
  const me = useAsync(() => api<Me>("/me"));
  const sports = useAsync(() => api<Sport[]>("/sports"));
  const bookings = useAsync(() => api<MyBooking[]>("/me/bookings"));
  const meta = useAsync(() => api<{ today: string }>("/facilities"));

  const [name, setName] = useState("");
  const [bio, setBio] = useState("");
  const [levels, setLevels] = useState<Record<number, Level | "">>({});
  const [avail, setAvail] = useState<Record<number, { on: boolean; from: number; to: number }>>({});
  const [saving, setSaving] = useState(false);
  const [newToAui, setNewToAui] = useState(false);

  useEffect(() => {
    if (!me.data) return;
    setName(me.data.name);
    setBio(me.data.bio ?? "");
    setNewToAui(me.data.newToAui);
    setLevels(Object.fromEntries(me.data.interests.map((i) => [i.sportId, i.level])));
    const a: Record<number, { on: boolean; from: number; to: number }> = {};
    for (let d = 0; d < 7; d++) {
      const w = me.data.availability.find((x) => x.weekday === d);
      a[d] = w ? { on: true, from: w.startHour, to: w.endHour } : { on: false, from: 17, to: 21 };
    }
    setAvail(a);
  }, [me.data]);

  async function save() {
    setSaving(true);
    try {
      await api("/me", {
        method: "PUT",
        body: {
          name, bio: bio || null, newToAui,
          interests: Object.entries(levels).filter(([, l]) => l).map(([sportId, level]) => ({ sportId: Number(sportId), level })),
          availability: Object.entries(avail).filter(([, a]) => a.on && a.from < a.to).map(([weekday, a]) => ({ weekday: Number(weekday), startHour: a.from, endHour: a.to })),
        },
      });
      toast("Profile saved. Your suggestions are updated.");
      me.reload();
    } catch (e) { toast((e as Error).message); }
    finally { setSaving(false); }
  }

  async function cancel(b: MyBooking) {
    if (!confirm("Cancel this booking? The slot is released for other students.")) return;
    try {
      const r = await api<{ refund: number; price: number }>(`/bookings/${b.bookingId}/cancel`, { body: {} });
      toast(`Cancelled. Refund: ${r.refund} of ${r.price} MAD`);
      bookings.reload();
      me.reload();
    } catch (e) { toast((e as Error).message); }
  }

  const today = meta.data?.today ?? "";
  const upcoming = bookings.data?.filter((b) => b.status === "CONFIRMED" && b.date >= today) ?? [];
  const history = bookings.data?.filter((b) => !(b.status === "CONFIRMED" && b.date >= today)) ?? [];
  const hours = Array.from({ length: 17 }, (_, i) => i + 7);

  return (
    <main className="page">
      <div className="row between">
        <h1>Profile</h1>
        <button className="btn ghost small" onClick={() => { session.clear(); resetSocket(); nav("/login"); }}>Sign out</button>
      </div>

      <section className="stack">
        <div className="section-title"><h2>My bookings</h2>{me.data && <span className="chip orange">{me.data.quota.left}/{me.data.quota.weeklyCap} left this week</span>}</div>
        {upcoming.length === 0 && <p className="muted">No upcoming bookings. <Link className="link" to="/book">Book a court</Link></p>}
        {upcoming.map((b) => (
          <div key={b.bookingId} className="card row between">
            <Link to={b.game ? `/games/${b.game.id}` : "#"}>
              <b>{b.sport.name} · {b.facility.name}</b>
              <p className="muted">{dayLabel(b.date, today)} {hourLabel(b.startHour)} · {b.game ? `${b.game.filled}/${b.game.capacity}` : ""} · {b.isHost ? `host · ${b.price} MAD` : "player"}</p>
            </Link>
            {b.isHost && <button className="btn danger small" onClick={() => cancel(b)}>Cancel</button>}
          </div>
        ))}
        {history.length > 0 && (
          <details>
            <summary className="muted">Past and cancelled ({history.length})</summary>
            <div className="stack" style={{ marginTop: 8 }}>
              {history.slice(0, 15).map((b) => (
                <div key={b.bookingId} className="row between muted">
                  <span>{b.sport.name} · {dayLabel(b.date)} {hourLabel(b.startHour)}</span>
                  <span>{b.status === "CANCELLED" ? `cancelled${b.refund != null ? `, refund ${b.refund} MAD` : ""}` : "played"}</span>
                </div>
              ))}
            </div>
          </details>
        )}
      </section>

      <section className="card stack">
        <h2>About me</h2>
        <label className="field">Name<input value={name} onChange={(e) => setName(e.target.value)} /></label>
        <label className="field">Short bio<input maxLength={200} value={bio} onChange={(e) => setBio(e.target.value)} /></label>
        <label className="toggle">
          <input type="checkbox" checked={newToAui} onChange={(e) => setNewToAui(e.target.checked)} />
          <span><b>I'm new at AUI</b><br /><span className="muted">First semester or exchange student: we show you lobbies where newcomers are welcome first.</span></span>
        </label>
        <p className="muted">{me.data?.email}</p>
      </section>

      {me.data && me.data.ratings.some((r) => r.games > 0) && (
        <section className="card stack">
          <div className="row between"><h2>My ratings</h2><Link className="link" to="/leaderboard">Leaderboard</Link></div>
          {me.data.ratings.filter((r) => r.games > 0).map((r) => (
            <div key={r.sportId} className="row between">
              <span>{r.sport.name}</span>
              <span><b>{r.rating}</b> <span className="muted">· {r.wins}W / {r.games} ranked games</span></span>
            </div>
          ))}
        </section>
      )}

      <section className="card stack">
        <h2>My sports and level</h2>
        {sports.data?.map((s) => (
          <div key={s.id} className="row between">
            <span>{s.name}</span>
            <select style={{ width: 160 }} value={levels[s.id] ?? ""} onChange={(e) => setLevels({ ...levels, [s.id]: e.target.value as Level | "" })} aria-label={`${s.name} level`}>
              <option value="">I don't play</option><option value="BEGINNER">Beginner</option>
              <option value="INTERMEDIATE">Intermediate</option><option value="ADVANCED">Advanced</option>
            </select>
          </div>
        ))}
      </section>

      <section className="card stack">
        <h2>When I'm usually free</h2>
        {WEEKDAYS.map((d, i) => avail[i] && (
          <div key={d} className="row">
            <label className="row" style={{ width: 120 }}>
              <input type="checkbox" style={{ width: "auto" }} checked={avail[i].on} onChange={(e) => setAvail({ ...avail, [i]: { ...avail[i], on: e.target.checked } })} />
              {d.slice(0, 3)}
            </label>
            <select disabled={!avail[i].on} value={avail[i].from} onChange={(e) => setAvail({ ...avail, [i]: { ...avail[i], from: Number(e.target.value) } })} aria-label={`${d} from`}>
              {hours.map((h) => <option key={h} value={h}>{hourLabel(h)}</option>)}
            </select>
            <span className="muted">to</span>
            <select disabled={!avail[i].on} value={avail[i].to} onChange={(e) => setAvail({ ...avail, [i]: { ...avail[i], to: Number(e.target.value) } })} aria-label={`${d} to`}>
              {hours.map((h) => <option key={h} value={h + 1}>{hourLabel(h + 1)}</option>)}
            </select>
          </div>
        ))}
      </section>

      <button className="btn orange block" disabled={saving} onClick={save}>{saving ? "Saving…" : "Save profile"}</button>
    </main>
  );
}
