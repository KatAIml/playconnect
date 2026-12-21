import { useCallback, useEffect, useMemo, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { api, type Facility, type GameType, type Level, type Slot, type Sport } from "../lib/api";
import { useAsync } from "../lib/useAsync";
import { useRealtime } from "../lib/realtime";
import { addDays, dayLabel, hourLabel, typeLabel } from "../lib/format";
import { useToast } from "../components/Toast";

interface Meta { today: string; maxDaysAhead: number; facilities: Facility[] }

/** FR-06: book in at most 3 screens: 1 place, 2 time, 3 game setup. */
export default function BookPage() {
  const nav = useNavigate();
  const toast = useToast();
  const [params] = useSearchParams();
  const meta = useAsync(() => api<Meta>("/facilities"));
  const me = useAsync(() => api<{ quota: { left: number; weeklyCap: number } }>("/me"));

  const [step, setStep] = useState(1);
  const [sport, setSport] = useState<Sport | null>(null);
  const [facility, setFacility] = useState<Facility | null>(null);
  const [date, setDate] = useState<string>("");
  const [hour, setHour] = useState<number | null>(null);
  const [slots, setSlots] = useState<Slot[]>([]);
  const [type, setType] = useState<GameType>("MIXED");
  const [capacity, setCapacity] = useState<number>(4);
  const [level, setLevel] = useState<Level | "">("");
  const [note, setNote] = useState("");
  const [ranked, setRanked] = useState(false);
  const [social, setSocial] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const sports = useMemo(() => {
    const map = new Map<number, Sport>();
    meta.data?.facilities.forEach((f) => f.sports.forEach((s) => map.set(s.id, s)));
    return [...map.values()];
  }, [meta.data]);

  // deep link from the assistant: /book?facility=1&date=...&hour=20
  useEffect(() => {
    if (!meta.data) return;
    setDate((d) => d || params.get("date") || meta.data!.today);
    const fid = Number(params.get("facility"));
    const f = meta.data.facilities.find((x) => x.id === fid);
    if (f) {
      setFacility(f);
      setSport(f.sports[0]);
      setCapacity(f.sports[0].playersPerGame);
      if (params.get("hour")) setHour(Number(params.get("hour")));
      setStep(2);
    }
  }, [meta.data, params]);

  const loadSlots = useCallback(async () => {
    if (!facility || !date) return;
    const res = await api<{ slots: Slot[] }>(`/facilities/${facility.id}/slots?date=${date}`);
    setSlots(res.slots);
  }, [facility, date]);
  useEffect(() => { loadSlots(); }, [loadSlots]);
  // live grid: another student booked or a staff member closed a slot
  useRealtime("slots:changed", useCallback((p?: { facilityId: number; date: string }) => {
    if (facility && (!p || (p.facilityId === facility.id && p.date === date))) loadSlots();
  }, [facility, date, loadSlots]));

  useEffect(() => {
    if (hour !== null && slots.length && slots.find((s) => s.hour === hour)?.state !== "FREE") setHour(null);
  }, [slots, hour]);

  async function confirm() {
    if (!facility || !sport || hour === null) return;
    setBusy(true);
    setError(null);
    try {
      const res = await api<{ game: { id: number } }>("/bookings", {
        body: { facilityId: facility.id, sportId: sport.id, date, startHour: hour, type, capacity, level: level || null, note: note || null, ranked: type !== "CLUB" && ranked, newcomersWelcome: type === "MIXED" && social },
      });
      toast(type === "MIXED" ? "Booked! Your game is on the match board." : "Booked!");
      nav(`/games/${res.game.id}`);
    } catch (e) {
      setError((e as Error).message);
      loadSlots();
    } finally {
      setBusy(false);
    }
  }

  if (!meta.data) return <main className="page"><p className="muted">Loading…</p></main>;
  const days = Array.from({ length: meta.data.maxDaysAhead + 1 }, (_, i) => addDays(meta.data!.today, i));
  const slot = slots.find((s) => s.hour === hour);

  return (
    <main className="page">
      <div className="row between">
        <h1>Book a court</h1>
        {me.data && <span className="chip orange">{me.data.quota.left}/{me.data.quota.weeklyCap} left this week</span>}
      </div>
      <div className="steps" aria-label={`Step ${step} of 3`}>{[1, 2, 3].map((s) => <span key={s} className={s <= step ? "on" : ""} />)}</div>

      {step === 1 && (
        <section className="stack">
          <h2>1. Sport and place</h2>
          <div className="chips">
            {sports.map((s) => (
              <button key={s.id} className={`chip ${sport?.id === s.id ? "active" : ""}`} onClick={() => { setSport(s); setFacility(null); setCapacity(s.playersPerGame); }}>{s.name}</button>
            ))}
          </div>
          {sport && meta.data.facilities.filter((f) => f.sports.some((s) => s.id === sport.id)).map((f) => (
            <button key={f.id} className="card picker" onClick={() => { setFacility(f); setStep(2); }}>
              <span className="ico" aria-hidden>{f.kind === "field" ? "⚽" : sport.name === "Tennis" ? "🎾" : sport.name === "Basketball" ? "🏀" : sport.name === "Futsal" ? "⚽" : "🏓"}</span>
              <div style={{ flex: 1 }}>
                <h3>{f.name}</h3>
                <p className="muted">Open {hourLabel(f.openHour)}–{hourLabel(f.closeHour)} · {f.pricePerHour} MAD/h{f.lightsFee ? ` (+${f.lightsFee} with lights)` : ""}</p>
              </div>
              <span aria-hidden>›</span>
            </button>
          ))}
          {!sport && <p className="muted">Pick a sport to see the courts.</p>}
        </section>
      )}

      {step === 2 && facility && (
        <section className="stack">
          <div className="row between">
            <h2>2. {facility.name}: pick a time</h2>
            <button className="btn ghost small" onClick={() => setStep(1)}>Change</button>
          </div>
          <div className="scroll-x" role="tablist" aria-label="Day">
            {days.map((d) => (
              <button key={d} role="tab" aria-selected={d === date} className={`chip ${d === date ? "active" : ""}`} onClick={() => { setDate(d); setHour(null); }}>{dayLabel(d, meta.data!.today)}</button>
            ))}
          </div>
          <div className="slots">
            {slots.map((s) => {
              const joinable = s.state === "BOOKED" && s.game?.type === "MIXED" && s.game.filled < s.game.capacity && !s.game.mine;
              return (
                <button
                  key={s.hour}
                  className={`slot ${s.state} ${hour === s.hour ? "selected" : ""} ${joinable ? "joinable" : ""}`}
                  disabled={s.state !== "FREE" && !joinable && !s.game?.mine}
                  onClick={() => (s.state === "FREE" ? setHour(s.hour) : s.game && nav(`/games/${s.game.id}`))}
                  aria-label={`${hourLabel(s.hour)} ${s.state.toLowerCase()}`}
                >
                  <b>{hourLabel(s.hour)}</b>
                  <span>
                    {s.state === "FREE" && `${s.price} MAD`}
                    {s.state === "BOOKED" && (s.game?.mine ? "Your game" : joinable ? `Join ${s.game!.filled}/${s.game!.capacity}` : "Booked")}
                    {s.state === "TEAM" && "Team"}
                    {s.state === "CLOSED" && "Closed"}
                    {s.state === "PAST" && "Past"}
                  </span>
                </button>
              );
            })}
          </div>
          <p className="muted">Grey hours are reserved for official teams, closed by the Sports Center, or past. Orange ones are open games you can join.</p>
          <button className="cta" disabled={hour === null} onClick={() => setStep(3)}>
            {hour === null ? "Pick a free hour" : `Continue · ${dayLabel(date, meta.data.today)} ${hourLabel(hour)}`}<span className="arrow">→</span>
          </button>
        </section>
      )}

      {step === 3 && facility && sport && hour !== null && (
        <section className="stack">
          <div className="row between">
            <h2>3. Your game</h2>
            <button className="btn ghost small" onClick={() => setStep(2)}>Change time</button>
          </div>
          <div className="card">
            <h3>{sport.name} · {facility.name}</h3>
            <p className="muted">{dayLabel(date, meta.data.today)} at {hourLabel(hour)} · {slot?.price ?? facility.pricePerHour} MAD, paid at the Sports Center</p>
          </div>
          <div className="stack">
            <span className="muted">Who can join?</span>
            <div className="grid2" style={{ gridTemplateColumns: "1fr 1fr 1fr" }}>
              {(["PRIVATE", "MIXED", "CLUB"] as GameType[]).map((t) => (
                <button key={t} className={`chip ${type === t ? "active" : ""}`} style={{ justifyContent: "center", padding: 10 }} onClick={() => setType(t)}>{typeLabel(t)}</button>
              ))}
            </div>
            <p className="muted">
              {type === "PRIVATE" && "Only people you invite."}
              {type === "MIXED" && "Shown on the match board: other students can ask to join, and we suggest compatible players."}
              {type === "CLUB" && "A club session: invite your club members."}
            </p>
          </div>
          <div className="grid2">
            <label className="field">Players
              <input type="number" min={2} max={sport.playersPerGame + (type === "CLUB" ? 4 : 0)} value={capacity} onChange={(e) => setCapacity(Number(e.target.value))} />
            </label>
            <label className="field">Level
              <select value={level} onChange={(e) => setLevel(e.target.value as Level | "")}>
                <option value="">Any level</option>
                <option value="BEGINNER">Beginner</option>
                <option value="INTERMEDIATE">Intermediate</option>
                <option value="ADVANCED">Advanced</option>
              </select>
            </label>
          </div>
          {type === "MIXED" && (
            <label className="toggle">
              <input type="checkbox" checked={social} onChange={(e) => setSocial(e.target.checked)} />
              <span><b>👋 Newcomers welcome</b><br /><span className="muted">An open lobby to meet new people. First-semester and exchange students see it first.</span></span>
            </label>
          )}
          {type !== "CLUB" && (
            <label className="toggle">
              <input type="checkbox" checked={ranked} onChange={(e) => setRanked(e.target.checked)} />
              <span><b>🏆 Ranked game</b><br /><span className="muted">After the game you record the result, and everyone's rating changes. We suggest players of a similar rating.</span></span>
            </label>
          )}
          <label className="field">Note for players (optional)
            <input maxLength={200} placeholder="e.g. friendly game, rackets available" value={note} onChange={(e) => setNote(e.target.value)} />
          </label>
          {error && <div className="notice error" role="alert">{error}</div>}
          <button className="cta orange" disabled={busy} onClick={confirm}>{busy ? "Booking…" : "Confirm booking"}<span className="arrow">✓</span></button>
        </section>
      )}
    </main>
  );
}
