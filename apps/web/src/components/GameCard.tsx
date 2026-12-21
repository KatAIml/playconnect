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

/** Match score as a small ring (0 to 100). */
export function ScoreRing({ score }: { score: number }) {
  const r = 19, c = 2 * Math.PI * r;
  return (
    <svg className="score-ring" viewBox="0 0 46 46" role="img" aria-label={`Match ${score}%`}>
      <circle cx="23" cy="23" r={r} fill="none" stroke="#edf1ef" strokeWidth="5" />
      <circle cx="23" cy="23" r={r} fill="none" stroke="#f59e2c" strokeWidth="5" strokeLinecap="round"
        strokeDasharray={`${(score / 100) * c} ${c}`} transform="rotate(-90 23 23)" />
      <text x="23" y="27" textAnchor="middle" fontSize="12" fontWeight="800" fill="#0b3b2c">{score}</text>
    </svg>
  );
}

export function GameCard({ game, today, action }: { game: GameSummary | BoardGame; today?: string; action?: React.ReactNode }) {
  const match = "match" in game ? game.match : null;
  const left = game.capacity - game.filled;
  return (
    <article className="card game">
      <div className="head">
        <div className="when">{dayLabel(game.date, today)}<b>{hourLabel(game.startHour)}</b></div>
        <div style={{ flex: 1, minWidth: 0 }}>
          <Link to={`/games/${game.id}`}><h3>{game.sport.name} · {game.facility.name}</h3></Link>
          <p className="muted">with {game.host.name} · {levelLabel(game.level)} · {typeLabel(game.type)}</p>
        </div>
        {match && <ScoreRing score={match.score} />}
      </div>
      <Roster members={game.members} capacity={game.capacity} />
      <div className="bar" aria-hidden><span style={{ width: `${(game.filled / game.capacity) * 100}%` }} /></div>
      {(game.ranked || game.newcomersWelcome || (left > 0 && left <= 2)) && (
        <div className="chips">
          {game.ranked && <span className="chip green">🏆 Ranked</span>}
          {game.newcomersWelcome && <span className="chip orange">👋 Newcomers welcome</span>}
          {left > 0 && left <= 2 && <span className="chip orange">Needs {left} more</span>}
        </div>
      )}
      {match && match.reasons.length > 0 && (
        <div className="chips" aria-label="Why we suggest it">
          {match.reasons.filter((r) => r !== "Newcomers welcome").map((r) => <span key={r} className="chip gray">{r}</span>)}
        </div>
      )}
      {game.note && <p className="muted">“{game.note}”</p>}
      {action}
    </article>
  );
}
