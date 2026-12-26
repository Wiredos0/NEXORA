import React, { useCallback, useEffect, useState } from "react";
import { io } from "socket.io-client";
import { API_BASE_URL } from "./config";
import ChatRoom from "./ChatRoom";
import "./app.css";

const TOKEN_KEY = "nexora_token";
const STAFF = ["owner", "admin", "developer"];

async function api(path, method = "GET", body) {
  const token = localStorage.getItem(TOKEN_KEY);
  const response = await fetch(`${API_BASE_URL}${path}`, {
    method,
    headers: {
      "Content-Type": "application/json",
      ...(token && { Authorization: `Bearer ${token}` })
    },
    body: body && JSON.stringify(body)
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok || !data.success) {
    throw Object.assign(new Error(data.message || "Request failed. Try again."), { status: response.status });
  }
  return data;
}

function isAdult(date) {
  const limit = new Date(date);
  limit.setFullYear(limit.getFullYear() + 18);
  return limit <= new Date();
}

function Avatar({ user }) {
  return user.avatar?.startsWith("https://")
    ? <img className="nx-avatar" src={user.avatar} alt="" referrerPolicy="no-referrer" />
    : <span className="nx-avatar">{user.username?.[0]?.toUpperCase()}</span>;
}

function Modal({ title, onClose, children }) {
  useEffect(() => {
    const onKey = (e) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);
  return (
    <div className="nx-overlay">
      <div className="nx-modal" role="dialog" aria-label={title}>
        <header><h2>{title}</h2><button onClick={onClose}>Close</button></header>
        {children}
      </div>
    </div>
  );
}

function Auth({ mode, setMode, onDone }) {
  const register = mode === "register";
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [show, setShow] = useState(false);
  const [slow, setSlow] = useState(false);

  useEffect(() => {
    setSlow(false);
    if (!busy) return undefined;
    const timer = setTimeout(() => setSlow(true), 5000);
    return () => clearTimeout(timer);
  }, [busy]);

  const submit = async (e) => {
    e.preventDefault();
    const form = Object.fromEntries(new FormData(e.currentTarget));
    if (register && !isAdult(form.dateOfBirth)) return setError("You must be 18 or older to join.");
    setBusy(true);
    setError("");
    try {
      onDone(await api(`/api/auth/${mode}`, "POST", form));
    } catch (err) {
      setError(err.message);
      setBusy(false);
    }
  };

  return (
    <Modal title={register ? "Create your account" : "Sign in"} onClose={() => setMode(null)}>
      <form onSubmit={submit}>
        {register && (
          <label>Username
            <input name="username" required pattern="[A-Za-z0-9_]{3,20}" title="3 to 20 letters, numbers or _" autoComplete="username" />
          </label>
        )}
        <label>{register ? "Email" : "Email or username"}
          <input name="email" type={register ? "email" : "text"} required maxLength={254} autoCapitalize="none" />
        </label>
        {register && (
          <label>Date of birth
            <input name="dateOfBirth" type="date" required />
          </label>
        )}
        <label>Password
          <input name="password" type={show ? "text" : "password"} required minLength={8} maxLength={72}
            autoComplete={register ? "new-password" : "current-password"} />
        </label>
        <label className="nx-check"><input type="checkbox" checked={show} onChange={() => setShow(!show)} /> Show password</label>
        {register && <label className="nx-check"><input type="checkbox" required /> I am 18 or older and will follow the community rules</label>}
        {slow && <p role="status">The server is waking up. This can take about a minute.</p>}
        {error && <p className="nx-error" role="alert">{error}</p>}
        <button className="nx-primary" disabled={busy}>{busy ? "Please wait…" : register ? "Create account" : "Sign in"}</button>
      </form>
      <button onClick={() => { setError(""); setMode(register ? "login" : "register"); }}>
        {register ? "I already have an account" : "Create a new account"}
      </button>
    </Modal>
  );
}

function Profile({ user, setUser, onClose }) {
  const [note, setNote] = useState("");
  const save = async (e) => {
    e.preventDefault();
    try {
      const data = await api("/api/auth/me", "PATCH", Object.fromEntries(new FormData(e.currentTarget)));
      setUser(data.user);
      setNote(data.message);
    } catch (err) {
      setNote(err.message);
    }
  };
  return (
    <Modal title="Your profile" onClose={onClose}>
      <form onSubmit={save}>
        <Avatar user={user} />
        <label>Bio<textarea name="bio" maxLength={160} defaultValue={user.bio} /></label>
        <label>Picture link (https)<input name="avatar" type="url" maxLength={2048} defaultValue={user.avatar} /></label>
        <button className="nx-primary">Save profile</button>
        <p role="status">{note}</p>
      </form>
    </Modal>
  );
}

function useLoader(load) {
  const [data, setData] = useState(null);
  const [note, setNote] = useState("");
  const reload = useCallback(() => load().then(setData).catch((e) => setNote(e.message)), [load]);
  useEffect(() => { reload(); }, [reload]);
  const act = async (...args) => {
    try {
      setNote((await api(...args)).message);
      reload();
    } catch (e) {
      setNote(e.message);
    }
  };
  return { data, note, act };
}

const loadFriends = async () => {
  const [a, b] = await Promise.all([api("/api/friends"), api("/api/friends/requests")]);
  return { friends: a.friends, requests: b.requests };
};

function Friends({ onClose }) {
  const { data, note, act } = useLoader(loadFriends);
  return (
    <Modal title="Friends" onClose={onClose}>
      <p role="status">{note || (!data && "Loading…")}</p>
      {data?.requests.map((r) => (
        <div className="nx-row" key={r.id}>
          <Avatar user={r.user} /><span>{r.user.username} wants to be friends</span>
          <button onClick={() => act(`/api/friends/requests/${r.id}`, "PATCH", { action: "accept" })}>Accept</button>
          <button onClick={() => act(`/api/friends/requests/${r.id}`, "PATCH", { action: "reject" })}>Reject</button>
        </div>
      ))}
      {data?.friends.map((f) => (
        <div className="nx-row" key={f.id}>
          <Avatar user={f} /><span>{f.username} ({f.isOnline ? "online" : "offline"})</span>
          <button onClick={() => window.confirm(`Remove ${f.username}?`) && act(`/api/friends/${f.id}`, "DELETE")}>Remove</button>
        </div>
      ))}
      {data && !data.friends.length && <p>No friends yet. Use “Add friend” during a chat.</p>}
    </Modal>
  );
}

const loadBlocked = () => api("/api/blocks");

function Blocked({ onClose }) {
  const { data, note, act } = useLoader(loadBlocked);
  return (
    <Modal title="Blocked users" onClose={onClose}>
      <p role="status">{note || (!data && "Loading…")}</p>
      {data?.users.map((u) => (
        <div className="nx-row" key={u.id}>
          <Avatar user={u} /><span>{u.username}</span>
          <button onClick={() => window.confirm(`Unblock ${u.username}?`) && act(`/api/users/${u.id}/block`, "DELETE")}>Unblock</button>
        </div>
      ))}
      {data && !data.users.length && <p>You haven’t blocked anyone.</p>}
    </Modal>
  );
}

const loadAdmin = async () => {
  const [a, b] = await Promise.all([api("/api/admin/overview"), api("/api/admin/reports")]);
  return { overview: a.overview, reports: b.reports };
};

function Admin({ onClose }) {
  const { data, note, act } = useLoader(loadAdmin);
  return (
    <Modal title="Admin" onClose={onClose}>
      <p role="status">{note || (!data && "Loading…")}</p>
      {data && <p>Users {data.overview.totalUsers}, online {data.overview.onlineUsers}, banned {data.overview.bannedUsers}, pending reports {data.overview.pendingReports}</p>}
      {data?.reports.filter((r) => r.status === "pending").map((r) => (
        <div className="nx-row" key={r._id}>
          <span>{r.reportedUser?.username || "Deleted user"}: {r.reason} (by {r.reporter?.username || "unknown"})</span>
          {r.reportedUser && <button onClick={() => window.confirm("Ban this user?") && act(`/api/admin/users/${r.reportedUser._id}`, "PATCH", { action: "ban" })}>Ban</button>}
          <button onClick={() => act(`/api/admin/reports/${r._id}`, "PATCH", { status: "reviewed" })}>Reviewed</button>
          <button onClick={() => act(`/api/admin/reports/${r._id}`, "PATCH", { status: "dismissed" })}>Dismiss</button>
        </div>
      ))}
    </Modal>
  );
}

export default function App() {
  const [user, setUser] = useState(null);
  const [token, setToken] = useState(() => localStorage.getItem(TOKEN_KEY));
  const [socket, setSocket] = useState(null);
  const [online, setOnline] = useState(0);
  const [panel, setPanel] = useState(null);
  const [problem, setProblem] = useState("");
  const close = useCallback(() => setPanel(null), []);

  // Wake a sleeping server before the person tries to sign in
  useEffect(() => {
    fetch(`${API_BASE_URL}/api/health`).catch(() => {});
  }, []);

  const logout = useCallback(() => {
    localStorage.removeItem(TOKEN_KEY);
    setToken(null);
    setUser(null);
    setPanel(null);
  }, []);

  useEffect(() => {
    if (!token) return;
    api("/api/auth/me")
      .then((data) => setUser(data.user))
      .catch((e) => (e.status === 401 ? logout() : setProblem("Can’t reach the server. Refresh to try again.")));
  }, [token, logout]);

  const userId = user?.id;
  useEffect(() => {
    if (!token || !userId) return undefined;
    const s = io(API_BASE_URL, { auth: { token } });
    s.on("connect", () => { setProblem(""); s.emit("online:request"); });
    s.on("online:count", (p) => setOnline(Number(p.count) || 0));
    s.on("connect_error", () => setProblem("Live connection failed. Retrying…"));
    setSocket(s);
    return () => { s.disconnect(); setSocket(null); };
  }, [token, userId]);

  const signedIn = (data) => {
    localStorage.setItem(TOKEN_KEY, data.token);
    setToken(data.token);
    setUser(data.user);
    setPanel(null);
  };

  const start = () => setPanel(user ? "chat" : "register");

  return (
    <div className="nx">
      <nav>
        <strong>NEXORA</strong>
        {user ? (
          <>
            <button onClick={() => setPanel("friends")}>Friends</button>
            <button onClick={() => setPanel("profile")}>Profile</button>
            <button onClick={() => setPanel("blocked")}>Blocked</button>
            {STAFF.includes(user.role) && <button onClick={() => setPanel("admin")}>Admin</button>}
            <button onClick={logout}>Log out</button>
          </>
        ) : (
          <button onClick={() => setPanel("login")}>Sign in</button>
        )}
      </nav>
      {problem && <p className="nx-error" role="alert">{problem}</p>}

      <main>
        <section className="nx-hero">
          <h1>Meet beyond names.</h1>
          <p>{user ? `Hi ${user.username}. Someone new is one tap away.` : "Talk one to one with someone you haven’t met yet."}</p>
          <button className="nx-primary" onClick={start}>{user ? "Find a stranger" : "Join NEXORA"}</button>
          {user && <p className="nx-live">{online} online now</p>}
        </section>
        <section>
          <h2>Community rules</h2>
          <ul>
            <li>Adults only, 18 and older.</li>
            <li>No harassment, hate or unwanted sexual messages.</li>
            <li>Never share passwords, money or private details.</li>
            <li>Report or block anyone who makes you uncomfortable.</li>
          </ul>
        </section>
      </main>
      <footer>© 2026 NEXORA</footer>

      {(panel === "login" || panel === "register") && <Auth mode={panel} setMode={setPanel} onDone={signedIn} />}
      {user && panel === "chat" && <ChatRoom socket={socket} onClose={close} />}
      {user && panel === "profile" && <Profile user={user} setUser={setUser} onClose={close} />}
      {user && panel === "friends" && <Friends onClose={close} />}
      {user && panel === "blocked" && <Blocked onClose={close} />}
      {user && panel === "admin" && <Admin onClose={close} />}
    </div>
  );
}
