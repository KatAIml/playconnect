import { useCallback, useEffect, useState, type ReactNode } from "react";
import { Navigate, NavLink, Route, Routes, useLocation } from "react-router-dom";
import { api, session } from "./lib/api";
import { useRealtime } from "./lib/realtime";
import { ToastProvider } from "./components/Toast";
import { initials } from "./lib/format";
import LoginPage from "./pages/LoginPage";
import HomePage from "./pages/HomePage";
import BookPage from "./pages/BookPage";
import GamesPage from "./pages/GamesPage";
import GamePage from "./pages/GamePage";
import InboxPage from "./pages/InboxPage";
import ProfilePage from "./pages/ProfilePage";
import StaffPage from "./pages/StaffPage";
import LeaderboardPage from "./pages/LeaderboardPage";

const icons: Record<string, ReactNode> = {
  home: <path d="M3 11l9-7 9 7v9a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z" />,
  book: <><rect x="3" y="5" width="18" height="16" rx="2" /><path d="M3 10h18M8 3v4M16 3v4" /></>,
  games: <><circle cx="12" cy="12" r="9" /><path d="M12 3a15 15 0 0 1 0 18M3 12h18" /></>,
  inbox: <path d="M4 4h16v12h-5l-3 3-3-3H4z" />,
  profile: <><circle cx="12" cy="8" r="4" /><path d="M4 21c1-4 4-6 8-6s7 2 8 6" /></>,
};

function Tab({ to, icon, label, badge }: { to: string; icon: string; label: string; badge?: number }) {
  return (
    <NavLink to={to} end={to === "/"}>
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden>{icons[icon]}</svg>
      {label}
      {badge ? <span className="badge" aria-label={`${badge} new`}>{badge}</span> : null}
    </NavLink>
  );
}

function StudentLayout({ children }: { children: ReactNode }) {
  const [unread, setUnread] = useState(0);
  const location = useLocation();
  const refresh = useCallback(() => {
    api<{ unread: number }>("/notifications").then((d) => setUnread(d.unread)).catch(() => {});
  }, []);
  useEffect(refresh, [refresh, location.pathname]);
  useRealtime("notifications:changed", refresh);
  const user = session.user()!;
  return (
    <div className="shell">
      <header className="topbar">
        <div className="brand"><span className="dot" aria-hidden /> <div>PlayConnect<small>Al Akhawayn University</small></div></div>
        <NavLink to="/profile" className="avatar lg" aria-label="Profile">{initials(user.name)}</NavLink>
      </header>
      {children}
      <div className="tabbar">
        <nav aria-label="Main">
          <Tab to="/" icon="home" label="Home" />
          <Tab to="/book" icon="book" label="Book" />
          <Tab to="/games" icon="games" label="Games" />
          <Tab to="/inbox" icon="inbox" label="Inbox" badge={unread} />
          <Tab to="/profile" icon="profile" label="Profile" />
        </nav>
      </div>
    </div>
  );
}

function RequireUser({ children, staff }: { children: ReactNode; staff?: boolean }) {
  const user = session.user();
  if (!user) return <Navigate to="/login" replace />;
  if (staff && user.role !== "STAFF") return <Navigate to="/" replace />;
  if (!staff && user.role === "STAFF") return <Navigate to="/staff" replace />;
  return <>{children}</>;
}

export default function App() {
  const student = (el: ReactNode) => <RequireUser><StudentLayout>{el}</StudentLayout></RequireUser>;
  return (
    <ToastProvider>
      <Routes>
        <Route path="/login" element={<LoginPage />} />
        <Route path="/" element={student(<HomePage />)} />
        <Route path="/book" element={student(<BookPage />)} />
        <Route path="/games" element={student(<GamesPage />)} />
        <Route path="/games/:id" element={student(<GamePage />)} />
        <Route path="/inbox" element={student(<InboxPage />)} />
        <Route path="/leaderboard" element={student(<LeaderboardPage />)} />
        <Route path="/profile" element={student(<ProfilePage />)} />
        <Route path="/staff" element={<RequireUser staff><StaffPage /></RequireUser>} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </ToastProvider>
  );
}
