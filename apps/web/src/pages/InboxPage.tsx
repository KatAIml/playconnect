import { useCallback, useEffect } from "react";
import { Link } from "react-router-dom";
import { api, type GameSummary } from "../lib/api";
import { useAsync } from "../lib/useAsync";
import { useRealtime } from "../lib/realtime";
import { dayLabel, hourLabel } from "../lib/format";
import { useToast } from "../components/Toast";

interface Notification { id: number; type: string; text: string; link: string | null; read: boolean; createdAt: string }
interface InboxItem { id: number; kind: "request" | "invitation"; status: string; message: string | null; user: { id: number; name: string }; game: GameSummary }

/** W09 Join requests + W10 Notifications */
export default function InboxPage() {
  const toast = useToast();
  const notes = useAsync(() => api<{ items: Notification[]; unread: number }>("/notifications"));
  const inbox = useAsync(() => api<InboxItem[]>("/inbox"));
  const reload = useCallback(() => { notes.reload(); inbox.reload(); }, [notes.reload, inbox.reload]);
  useRealtime("notifications:changed", reload);

  useEffect(() => {
    if (notes.data?.unread) api("/notifications/read", { body: {} }).catch(() => {});
  }, [notes.data?.unread]);

  async function answer(item: InboxItem, accept: boolean) {
    const path = item.kind === "request" ? `/requests/${item.id}/answer` : `/invitations/${item.id}/respond`;
    try {
      await api(path, { body: { accept } });
      toast(accept ? (item.kind === "request" ? `${item.user.name.split(" ")[0]} is in` : "You're in!") : "Declined");
      reload();
    } catch (e) { toast((e as Error).message); }
  }

  return (
    <main className="page">
      <h1>Inbox</h1>
      <section className="stack">
        <h2>Waiting for you</h2>
        {inbox.data?.length === 0 && <p className="muted">Nothing to answer.</p>}
        {inbox.data?.map((i) => (
          <div key={i.id} className="card stack">
            <Link to={`/games/${i.game.id}`}>
              <b>{i.kind === "request" ? `${i.user.name} wants to join` : `${i.game.host.name} invited you`}</b>
              <p className="muted">{i.game.sport.name} · {i.game.facility.name} · {dayLabel(i.game.date)} {hourLabel(i.game.startHour)} · {i.game.filled}/{i.game.capacity}</p>
            </Link>
            {i.message && <p>“{i.message}”</p>}
            <div className="row">
              <button className="btn small" onClick={() => answer(i, true)}>Accept</button>
              <button className="btn ghost small" onClick={() => answer(i, false)}>Decline</button>
            </div>
          </div>
        ))}
      </section>
      <section className="stack">
        <h2>Notifications</h2>
        {notes.data?.items.length === 0 && <p className="muted">No notifications yet.</p>}
        {notes.data?.items.map((n) => {
          const body = (
            <div className="card" style={{ borderLeft: n.read ? undefined : "4px solid var(--orange)" }}>
              <p>{n.text}</p>
              <p className="muted">{new Date(n.createdAt).toLocaleString()}</p>
            </div>
          );
          return n.link ? <Link key={n.id} to={n.link}>{body}</Link> : <div key={n.id}>{body}</div>;
        })}
      </section>
    </main>
  );
}
