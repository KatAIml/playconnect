import { useCallback, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { api, type GameSummary, type Level, type Match } from "../lib/api";
import { useAsync } from "../lib/useAsync";
import { useRealtime } from "../lib/realtime";
import { dayLabel, hourLabel, initials, levelLabel, typeLabel } from "../lib/format";
import { useToast } from "../components/Toast";

interface Detail extends GameSummary {
  past: boolean; isHost: boolean; isMember: boolean; acceptsRequests: boolean;
  myRequest: { id: number; status: string } | null;
  canRecordResult: boolean;
  result: { outcome: "TEAM_A" | "TEAM_B" | "DRAW"; scoreA: number | null; scoreB: number | null } | null;
  members: { id: number; name: string; level: Level | null; newToAui: boolean; team: "A" | "B" | null; rating: number | null }[];
  requests: { id: number; status: string; message: string | null; user: { id: number; name: string; level: Level | null } }[];
}
interface Suggestion { id: number; name: string; level: Level | null; match: Match }

export default function GamePage() {
  const { id } = useParams();
  const nav = useNavigate();
  const toast = useToast();
  const game = useAsync(() => api<Detail>(`/games/${id}`), [id]);
  const meta = useAsync(() => api<{ today: string }>("/facilities"));
  const [suggestions, setSuggestions] = useState<Suggestion[] | null>(null);
  const [message, setMessage] = useState("");
  const [invite, setInvite] = useState<{ message: string; source: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [teams, setTeams] = useState<Record<number, "A" | "B">>({});
  const [scoreA, setScoreA] = useState("");
  const [scoreB, setScoreB] = useState("");
  useRealtime("game:changed", useCallback((p: { gameId: number }) => { if (String(p.gameId) === id) game.reload(); }, [id, game.reload]));

  const run = async (fn: () => Promise<unknown>, done: string) => {
    setBusy(true);
    try { await fn(); if (done) toast(done); await game.reload(); }
    catch (e) { toast((e as Error).message); }
    finally { setBusy(false); }
  };

  if (game.error) return <main className="page"><div className="notice error">{game.error}</div><Link className="link" to="/games">Back to games</Link></main>;
  const g = game.data;
  if (!g) return <main className="page"><p className="muted">Loading…</p></main>;
  const today = meta.data?.today;
  const spots = g.capacity - g.filled;
  const cancelled = g.status !== "CONFIRMED";

  return (
    <main className="page">
      <button className="link" style={{ background: "none", border: 0, textAlign: "left", padding: 0, cursor: "pointer" }} onClick={() => nav(-1)}>‹ Back</button>
      <section className="card hero stack">
        <span className="muted">{typeLabel(g.type)} game · {levelLabel(g.level)}</span>
        <h1>{g.sport.name} · {g.facility.name}</h1>
        <div className="row between wrap">
          <span>{dayLabel(g.date, today)} at {hourLabel(g.startHour)}</span>
          <span className="chip orange">{g.filled}/{g.capacity} players</span>
        </div>
        {g.note && <p>“{g.note}”</p>}
        <div className="chips">
          {g.ranked && <span className="chip">🏆 Ranked: the result changes ratings</span>}
          {g.newcomersWelcome && <span className="chip orange">👋 Newcomers welcome</span>}
          {cancelled && <span className="chip">Cancelled</span>}
        </div>
      </section>

      <section className="card stack">
        <h2>Players</h2>
        {g.members.map((m) => (
          <div key={m.id} className="row">
            <span className="avatar">{initials(m.name)}</span>
            <div style={{ flex: 1 }}>
              <b>{m.name}</b>{m.id === g.host.id && <span className="muted"> · host</span>}
              {m.newToAui && <span className="muted"> · new at AUI</span>}
              {m.team && <span className="muted"> · team {m.team}</span>}
            </div>
            <span className="muted">{levelLabel(m.level)}{m.rating != null && ` · ${m.rating}`}</span>
          </div>
        ))}
        {spots > 0 && <p className="muted">{spots} spot{spots > 1 ? "s" : ""} left</p>}
        {g.result && (
          <div className="notice ok">
            Result: {g.result.outcome === "DRAW" ? "draw" : `team ${g.result.outcome === "TEAM_A" ? "A" : "B"} won`}
            {g.result.scoreA != null && g.result.scoreB != null && ` (${g.result.scoreA}–${g.result.scoreB})`}
          </div>
        )}
      </section>

      {g.canRecordResult && (
        <section className="card stack">
          <h2>Record the result</h2>
          <p className="muted">Put each player in a team, then pick the winner. Everyone's rating updates (Elo).</p>
          {g.members.map((m) => (
            <div key={m.id} className="team-pick">
              <span>{m.name} <span className="muted">({m.rating})</span></span>
              <div className="row">
                {(["A", "B"] as const).map((t) => (
                  <button key={t} className={`chip ${teams[m.id] === t ? "active" : ""}`} onClick={() => setTeams({ ...teams, [m.id]: t })}>Team {t}</button>
                ))}
              </div>
            </div>
          ))}
          <div className="grid2">
            <label className="field">Score team A<input type="number" min={0} max={99} value={scoreA} onChange={(e) => setScoreA(e.target.value)} /></label>
            <label className="field">Score team B<input type="number" min={0} max={99} value={scoreB} onChange={(e) => setScoreB(e.target.value)} /></label>
          </div>
          <div className="row wrap">
            {([["TEAM_A", "Team A won"], ["TEAM_B", "Team B won"], ["DRAW", "Draw"]] as const).map(([o, label]) => (
              <button key={o} className="btn small" disabled={busy || Object.keys(teams).length !== g.members.length} onClick={() => run(async () => {
                const ids = (t: "A" | "B") => g.members.filter((m) => teams[m.id] === t).map((m) => m.id);
                await api(`/games/${g.id}/result`, { body: { teamA: ids("A"), teamB: ids("B"), outcome: o, scoreA: scoreA === "" ? null : Number(scoreA), scoreB: scoreB === "" ? null : Number(scoreB) } });
              }, "Result saved, ratings updated")}>{label}</button>
            ))}
          </div>
        </section>
      )}

      {!g.isMember && !cancelled && !g.past && (
        <section className="card stack">
          {g.myRequest?.status === "PENDING" && <div className="notice ok">Request sent. {g.host.name.split(" ")[0]} will answer soon.</div>}
          {g.myRequest?.status === "INVITED" && (
            <div className="row wrap">
              <span style={{ flex: 1 }}>{g.host.name} invited you.</span>
              <button className="btn orange" disabled={busy} onClick={() => run(() => api(`/invitations/${g.myRequest!.id}/respond`, { body: { accept: true } }), "You're in!")}>Accept</button>
              <button className="btn ghost" disabled={busy} onClick={() => run(() => api(`/invitations/${g.myRequest!.id}/respond`, { body: { accept: false } }), "Invitation declined")}>Decline</button>
            </div>
          )}
          {g.myRequest?.status === "DECLINED" && <p className="muted">The host did not accept this time.</p>}
          {!g.myRequest && g.acceptsRequests && spots > 0 && (
            <>
              <label className="field">Message to the host (optional)
                <input maxLength={200} placeholder="Hi! I play intermediate padel." value={message} onChange={(e) => setMessage(e.target.value)} />
              </label>
              <button className="btn orange" disabled={busy} onClick={() => run(() => api(`/games/${g.id}/requests`, { body: { message } }), "Request sent")}>Ask to join</button>
            </>
          )}
        </section>
      )}

      {g.isMember && !g.isHost && !cancelled && !g.past && (
        <button className="btn danger" disabled={busy} onClick={() => run(() => api(`/games/${g.id}/leave`, { body: {} }), "You left the game")}>Leave this game</button>
      )}

      {g.isHost && !cancelled && (
        <>
          <section className="card stack">
            <h2>Join requests</h2>
            {g.requests.length === 0 && <p className="muted">No requests waiting.</p>}
            {g.requests.map((r) => (
              <div key={r.id} className="stack" style={{ borderTop: "1px solid var(--line)", paddingTop: 10 }}>
                <div className="row">
                  <span className="avatar">{initials(r.user.name)}</span>
                  <div style={{ flex: 1 }}><b>{r.user.name}</b><p className="muted">{levelLabel(r.user.level)} · {r.status === "INVITED" ? "invited, waiting for an answer" : "asked to join"}</p></div>
                </div>
                {r.message && <p>“{r.message}”</p>}
                {r.status === "PENDING" && (
                  <div className="row">
                    <button className="btn small" disabled={busy || spots === 0} onClick={() => run(() => api(`/requests/${r.id}/answer`, { body: { accept: true } }), `${r.user.name.split(" ")[0]} is in`)}>Accept</button>
                    <button className="btn ghost small" disabled={busy} onClick={() => run(() => api(`/requests/${r.id}/answer`, { body: { accept: false } }), "Declined")}>Decline</button>
                  </div>
                )}
              </div>
            ))}
          </section>

          {spots > 0 && !g.past && (
            <section className="card stack">
              <div className="row between">
                <h2>Fill your game</h2>
                <button className="btn ghost small" onClick={async () => setSuggestions(await api<Suggestion[]>(`/games/${g.id}/suggestions`))}>Suggest players</button>
              </div>
              <p className="muted">AI suggests, you decide. Suggestions use sport, level, free hours and past games only.</p>
              {suggestions?.length === 0 && <p className="muted">No compatible players found yet.</p>}
              {suggestions?.map((s) => (
                <div key={s.id} className="row">
                  <span className="avatar">{initials(s.name)}</span>
                  <div style={{ flex: 1 }}>
                    <b>{s.name}</b> <span className="score">{s.match.score}%</span>
                    <p className="muted">{levelLabel(s.level)} · {s.match.reasons.join(" · ")}</p>
                  </div>
                  <button className="btn small" disabled={busy} onClick={() => run(async () => {
                    await api(`/games/${g.id}/invite`, { body: { userId: s.id } });
                    setSuggestions((cur) => cur?.filter((x) => x.id !== s.id) ?? null);
                  }, `Invitation sent to ${s.name.split(" ")[0]}`)}>Invite</button>
                </div>
              ))}
              <button className="btn orange" disabled={busy} onClick={() => run(async () => {
                const r = await api<{ invited: { name: string }[] }>(`/games/${g.id}/invite-top`, { body: {} });
                toast(r.invited.length ? `Invited ${r.invited.map((p) => p.name.split(" ")[0]).join(", ")}` : "No compatible players to invite");
                setSuggestions(null);
              }, "")}>Fill my team: invite the best matches</button>
              <button className="btn ghost" onClick={async () => {
                try { setInvite(await api(`/games/${g.id}/invite-message`, { body: {} })); } catch (e) { toast((e as Error).message); }
              }}>Write an invitation for me</button>
              {invite && (
                <div className="stack">
                  <textarea rows={3} value={invite.message} onChange={(e) => setInvite({ ...invite, message: e.target.value })} />
                  <div className="row between">
                    <span className="source">Written by {invite.source === "claude" ? "Claude (AI)" : "a template"}</span>
                    <button className="btn small" onClick={() => { navigator.clipboard?.writeText(invite.message); toast("Copied. Paste it in your group chat."); }}>Copy</button>
                  </div>
                </div>
              )}
            </section>
          )}

          {!g.past && (
            <button className="btn danger" disabled={busy} onClick={() => {
              if (!confirm("Cancel this booking? The slot is released for other students.")) return;
              run(async () => {
                const r = await api<{ refund: number; price: number }>(`/bookings/${g.bookingId}/cancel`, { body: {} });
                toast(`Cancelled. Refund: ${r.refund} of ${r.price} MAD`);
              }, "");
            }}>Cancel booking</button>
          )}
        </>
      )}
    </main>
  );
}
