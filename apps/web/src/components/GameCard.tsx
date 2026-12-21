import { Link } from "react-router-dom";
import type { BoardGame, GameSummary } from "../lib/api";
import { dayLabel, hourLabel, initials, levelLabel, typeLabel } from "../lib/format";

export function Roster({ members, capacity }: { members: { id: number; name: string }[]; capacity: number }) {
  const shown = members.slice(0, 5);
  const empty = Math.max(0, Math.min(capacity, 6) - shown.length);
  return (
    <div className="roster">
      <div className="avatars" aria-hidden>
        {shown.map((m) => <span key={m.id} className="avatar" title={m.name}>{initials(m.name)}</span>)}
        {Array.from({ length: empty }).map((_, i) => <span key={i} className="avatar empty">+</span>)}
      </div>
      <b>{members.length}/{capacity}</b>
      <span className="muted">players</span>
    </div>
  );
}

export function GameCard({ game, today, action }: { game: GameSummary | BoardGame; today?: string; action?: React.ReactNode }) {
  const match = "match" in game ? game.match : null;
  return (
    <article className="card game">
      <div className="row">
        <div className="when">{dayLabel(game.date, today)}<b>{hourLabel(game.startHour)}</b></div>
        <div style={{ flex: 1 }}>
          <Link to={`/games/${game.id}`}><h3>{game.sport.name} · {game.facility.name}</h3></Link>
          <p className="muted">Host {game.host.name} · {levelLabel(game.level)} · {typeLabel(game.type)}</p>
        </div>
        {match && <div className="score" title="Match score">{match.score}%</div>}
      </div>
      <Roster members={game.members} capacity={game.capacity} />
      <div className="bar" aria-hidden><span style={{ width: `${(game.filled / game.capacity) * 100}%` }} /></div>
      {(game.ranked || game.newcomersWelcome || game.capacity - game.filled <= 2) && (
        <div className="chips">
          {game.ranked && <span className="chip">🏆 Ranked</span>}
          {game.newcomersWelcome && <span className="chip orange">👋 Newcomers welcome</span>}
          {game.capacity - game.filled > 0 && game.capacity - game.filled <= 2 && <span className="chip orange">Needs {game.capacity - game.filled} more</span>}
        </div>
      )}
      {match && match.reasons.length > 0 && (
        <div className="chips" aria-label="Why we suggest it">
          {match.reasons.map((r) => <span key={r} className="chip gray">{r}</span>)}
        </div>
      )}
      {game.note && <p className="muted">“{game.note}”</p>}
      {action}
    </article>
  );
}
