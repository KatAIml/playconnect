import { useState, type FormEvent } from "react";
import { useNavigate } from "react-router-dom";
import { api, session, type SessionUser } from "../lib/api";
import { resetSocket } from "../lib/realtime";

const DEMO = [
  { email: "s.benali@aui.ma", who: "Sara · student" },
  { email: "m.alaoui@aui.ma", who: "Mehdi · club captain" },
  { email: "l.novak@aui.ma", who: "Lukas · newcomer" },
  { email: "n.amrani@aui.ma", who: "Nadia · Sports Center staff" },
];

export default function LoginPage() {
  const nav = useNavigate();
  const [mode, setMode] = useState<"login" | "register">("login");
  const [email, setEmail] = useState("");
  const [name, setName] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const res = await api<{ token: string; user: SessionUser }>(`/auth/${mode}`, {
        body: mode === "login" ? { email, password } : { email, name, password },
      });
      session.save(res.token, res.user);
      resetSocket();
      nav(res.user.role === "STAFF" ? "/staff" : mode === "register" ? "/profile" : "/", { replace: true });
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="login">
      <div style={{ width: "100%", maxWidth: 400 }}>
        <div className="logo">
          <h1>PlayConnect</h1>
          <p>Book a field. Never play alone.</p>
        </div>
        <form className="card" onSubmit={submit}>
          <h2>{mode === "login" ? "Sign in with your AUI account" : "Create your account"}</h2>
          {error && <div className="notice error" role="alert">{error}</div>}
          <label className="field">AUI email
            <input type="email" required autoComplete="email" placeholder="you@aui.ma" value={email} onChange={(e) => setEmail(e.target.value)} />
          </label>
          {mode === "register" && (
            <label className="field">Full name
              <input required minLength={2} autoComplete="name" value={name} onChange={(e) => setName(e.target.value)} />
            </label>
          )}
          <label className="field">Password
            <input type="password" required minLength={mode === "register" ? 8 : 1} autoComplete={mode === "login" ? "current-password" : "new-password"} value={password} onChange={(e) => setPassword(e.target.value)} />
          </label>
          <button className="btn orange block" disabled={busy}>{busy ? "Please wait…" : mode === "login" ? "Sign in" : "Create account"}</button>
          <button type="button" className="btn ghost block" onClick={() => { setMode(mode === "login" ? "register" : "login"); setError(null); }}>
            {mode === "login" ? "New here? Create an account" : "I already have an account"}
          </button>
          {mode === "login" && (
            <div className="stack">
              <p className="muted">Demo accounts (password <b>playconnect2026</b>):</p>
              <div className="chips">
                {DEMO.map((d) => (
                  <button type="button" key={d.email} className="chip" onClick={() => { setEmail(d.email); setPassword("playconnect2026"); }}>{d.who}</button>
                ))}
              </div>
            </div>
          )}
        </form>
      </div>
    </main>
  );
}
