import { useEffect, useState, type FormEvent } from "react";
import { useNavigate } from "react-router-dom";
import { api, session, type Facility } from "../lib/api";
import { useAsync } from "../lib/useAsync";
import { useRealtime } from "../lib/realtime";
import { dayLabel, hourLabel, typeLabel } from "../lib/format";
import { useToast } from "../components/Toast";
import { resetSocket } from "../lib/realtime";

interface Overview {
  period: { from: string; to: string };
  totals: { bookings: number; upcoming: number; cancelled: number; revenue: number; avgFill: number; mixedShare: number };
  byFacility: { name: string; count: number }[];
  bySport: { name: string; count: number }[];
  byHour: { name: string; count: number }[];
  upcoming: { bookingId: number; date: string; startHour: number; facility: string; sport: string; host: string; type: string; filled: number; capacity: number; price: number }[];
}
interface Block { id: number; date: string; startHour: number; reason: string; facility: { name: string } }
interface Rules { weeklyCap: number; maxDaysAhead: number; fullRefundHours: number }
interface Report { id: number; reason: string; createdAt: string; reporter: { name: string }; reported: { name: string; email: string } }

function Gauge({ value, label }: { value: number; label: string }) {
  const r = 34, c = 2 * Math.PI * r;
  return (
    <svg width="92" height="92" viewBox="0 0 92 92" role="img" aria-label={`${label} ${value}%`}>
      <circle cx="46" cy="46" r={r} fill="none" stroke="#edf1ef" strokeWidth="9" />
      <circle cx="46" cy="46" r={r} fill="none" stroke="#f59e2c" strokeWidth="9" strokeLinecap="round" strokeDasharray={`${(value / 100) * c} ${c}`} transform="rotate(-90 46 46)" />
      <text x="46" y="50" textAnchor="middle" fontSize="19" fontWeight="800" fill="#0f1a16">{value}%</text>
    </svg>
  );
}

function Columns({ rows }: { rows: { name: string; count: number }[] }) {
  const max = Math.max(1, ...rows.map((r) => r.count));
  return (
    <div className="vbars">
      {rows.map((r) => (
        <div key={r.name} title={`${r.name}: ${r.count}`}>
          <i style={{ height: `${Math.max(4, (r.count / max) * 86)}px` }} />
          <span>{r.name.slice(0, 2)}</span>
        </div>
      ))}
    </div>
  );
}

function Bars({ rows }: { rows: { name: string; count: number }[] }) {
  const max = Math.max(1, ...rows.map((r) => r.count));
  return (
    <div className="stack">
      {rows.map((r) => (
        <div key={r.name} className="hbar">
          <span>{r.name}</span>
          <div className="bar" style={{ height: 10 }}><span style={{ width: `${(r.count / max) * 100}%`, background: "var(--green-2)" }} /></div>
          <b>{r.count}</b>
        </div>
      ))}
    </div>
  );
}

/** W16 Staff admin (desktop): FR-31 close slots, FR-34 rules, usage data. */
export default function StaffPage() {
  const nav = useNavigate();
  const toast = useToast();
  const overview = useAsync(() => api<Overview>("/staff/overview"));
  const blocks = useAsync(() => api<Block[]>("/staff/blocks"));
  const rules = useAsync(() => api<Rules>("/staff/rules"));
  const reports = useAsync(() => api<Report[]>("/staff/reports"));
  const meta = useAsync(() => api<{ today: string; facilities: Facility[] }>("/facilities"));
  useRealtime("slots:changed", () => { overview.reload(); });

  const [form, setForm] = useState({ facilityId: 0, date: "", startHour: 10, reason: "Maintenance" });
  const [ruleForm, setRuleForm] = useState<Rules | null>(null);
  useEffect(() => { if (rules.data) setRuleForm(rules.data); }, [rules.data]);
  useEffect(() => {
    if (meta.data && !form.facilityId) setForm((f) => ({ ...f, facilityId: meta.data!.facilities[0].id, date: meta.data!.today }));
  }, [meta.data, form.facilityId]);

  async function closeSlot(e: FormEvent) {
    e.preventDefault();
    try {
      const r = await api<{ cancelledBooking: { refund: number } | null }>("/staff/blocks", { body: form });
      toast(r.cancelledBooking ? "Slot closed. The booking there was cancelled with a full refund and players were notified." : "Slot closed.");
      blocks.reload(); overview.reload();
    } catch (err) { toast((err as Error).message); }
  }

  async function saveRules(e: FormEvent) {
    e.preventDefault();
    try { await api("/staff/rules", { method: "PUT", body: ruleForm }); toast("Rules saved"); rules.reload(); }
    catch (err) { toast((err as Error).message); }
  }

  async function cancelBooking(id: number) {
    const reason = prompt("Reason shown to the players:", "Facility unavailable");
    if (reason === null) return;
    try { await api(`/staff/bookings/${id}/cancel`, { body: { reason } }); toast("Booking cancelled, players notified"); overview.reload(); }
    catch (err) { toast((err as Error).message); }
  }

  const o = overview.data;
  const today = meta.data?.today;
  const fac = meta.data?.facilities.find((f) => f.id === form.facilityId);

  return (
    <div className="shell wide" style={{ paddingBottom: 24 }}>
      <header className="topbar dark">
        <div className="brand"><span className="dot" aria-hidden /> <div>PlayConnect · Sports Center<small>Staff dashboard</small></div></div>
        <button className="btn ghost small" style={{ color: "#fff", background: "transparent", borderColor: "#2f6b55" }} onClick={() => { session.clear(); resetSocket(); nav("/login"); }}>Sign out</button>
      </header>
      <main className="page">
        {o && (
          <>
            <p className="muted">Last 30 days and next 7 days ({o.period.from} to {o.period.to})</p>
            <div className="cols" style={{ gridTemplateColumns: "minmax(0,1fr) minmax(0,1.4fr)" }}>
              <div className="card gauge-card">
                <Gauge value={o.totals.avgFill} label="average fill" />
                <div><span className="eyebrow">Average fill</span><h2>{o.totals.avgFill}% of spots taken</h2><p className="muted">Across every game in the period. Matchmaking aims to push this up.</p></div>
              </div>
              <div className="card stack"><div className="row between"><span className="eyebrow">Bookings by start time</span><span className="muted">{o.totals.bookings} total</span></div><Columns rows={o.byHour} /></div>
            </div>
            <div className="staff-grid">
              <div className="card kpi"><b>{o.totals.bookings}</b><span className="muted">bookings</span></div>
              <div className="card kpi"><b>{o.totals.upcoming}</b><span className="muted">upcoming</span></div>

              <div className="card kpi"><b>{o.totals.mixedShare}%</b><span className="muted">open (Mixed) games</span></div>
              <div className="card kpi"><b>{o.totals.cancelled}</b><span className="muted">cancelled</span></div>
              <div className="card kpi"><b>{o.totals.revenue.toLocaleString()}</b><span className="muted">MAD in fees</span></div>
            </div>
          </>
        )}
        <div className="cols">
          <section className="card stack">
            <h2>Upcoming bookings</h2>
            <div style={{ overflowX: "auto" }}>
              <table>
                <thead><tr><th>When</th><th>Facility</th><th>Sport</th><th>Host</th><th>Game</th><th /></tr></thead>
                <tbody>
                  {o?.upcoming.map((b) => (
                    <tr key={b.bookingId}>
                      <td>{dayLabel(b.date, today)} {hourLabel(b.startHour)}</td><td>{b.facility}</td><td>{b.sport}</td><td>{b.host}</td>
                      <td>{typeLabel(b.type)} {b.filled}/{b.capacity}</td>
                      <td><button className="btn danger small" onClick={() => cancelBooking(b.bookingId)}>Cancel</button></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
          <div className="stack">
            <form className="card stack" onSubmit={closeSlot}>
              <h2>Close a slot</h2>
              <p className="muted">Maintenance or event. A booking already there is cancelled with a full refund and its players are notified.</p>
              <label className="field">Facility
                <select value={form.facilityId} onChange={(e) => setForm({ ...form, facilityId: Number(e.target.value) })}>
                  {meta.data?.facilities.map((f) => <option key={f.id} value={f.id}>{f.name}</option>)}
                </select>
              </label>
              <div className="grid2">
                <label className="field">Date<input type="date" min={today} value={form.date} onChange={(e) => setForm({ ...form, date: e.target.value })} /></label>
                <label className="field">Hour
                  <select value={form.startHour} onChange={(e) => setForm({ ...form, startHour: Number(e.target.value) })}>
                    {fac && Array.from({ length: fac.closeHour - fac.openHour }, (_, i) => fac.openHour + i).map((h) => <option key={h} value={h}>{hourLabel(h)}</option>)}
                  </select>
                </label>
              </div>
              <label className="field">Reason<input value={form.reason} maxLength={120} onChange={(e) => setForm({ ...form, reason: e.target.value })} /></label>
              <button className="btn orange">Close slot</button>
              {blocks.data && blocks.data.length > 0 && (
                <div className="stack">
                  <span className="muted">Closed slots</span>
                  {blocks.data.map((b) => (
                    <div key={b.id} className="row between">
                      <span>{b.facility.name} · {dayLabel(b.date.slice(0, 10), today)} {hourLabel(b.startHour)} · {b.reason}</span>
                      <button type="button" className="btn ghost small" onClick={async () => { await api(`/staff/blocks/${b.id}`, { method: "DELETE" }); blocks.reload(); }}>Reopen</button>
                    </div>
                  ))}
                </div>
              )}
            </form>
            {ruleForm && (
              <form className="card stack" onSubmit={saveRules}>
                <h2>Booking rules</h2>
                <div className="grid2" style={{ gridTemplateColumns: "1fr 1fr 1fr" }}>
                  <label className="field">Bookings / week<input type="number" min={1} max={14} value={ruleForm.weeklyCap} onChange={(e) => setRuleForm({ ...ruleForm, weeklyCap: Number(e.target.value) })} /></label>
                  <label className="field">Days ahead<input type="number" min={1} max={30} value={ruleForm.maxDaysAhead} onChange={(e) => setRuleForm({ ...ruleForm, maxDaysAhead: Number(e.target.value) })} /></label>
                  <label className="field">Full refund (h)<input type="number" min={0} max={72} value={ruleForm.fullRefundHours} onChange={(e) => setRuleForm({ ...ruleForm, fullRefundHours: Number(e.target.value) })} /></label>
                </div>
                <p className="muted">Cancelling later than the full-refund limit gives half the fee back.</p>
                <button className="btn">Save rules</button>
              </form>
            )}
          </div>
        </div>
        {o && (
          <div className="staff-grid" style={{ gridTemplateColumns: "repeat(auto-fit, minmax(300px, 1fr))" }}>
            <section className="card stack"><h2>By facility</h2><Bars rows={o.byFacility} /></section>
            <section className="card stack"><h2>By sport</h2><Bars rows={o.bySport} /></section>
          </div>
        )}
        <section className="card stack">
          <h2>Player reports</h2>
          {reports.data?.length === 0 && <p className="muted">No reports.</p>}
          {reports.data?.map((r) => (
            <div key={r.id} className="row between"><span><b>{r.reported.name}</b> reported by {r.reporter.name}: {r.reason}</span><span className="muted">{new Date(r.createdAt).toLocaleDateString()}</span></div>
          ))}
        </section>
      </main>
    </div>
  );
}
