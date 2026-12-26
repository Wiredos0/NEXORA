import React, { useEffect, useRef, useState } from "react";
import { API_BASE_URL } from "./config";
import "./chat.css";

const REACTIONS = ["❤️", "😂", "😮", "😢", "👍"];
const REASONS = ["Harassment", "Spam", "Inappropriate content", "Fake account", "Underage user", "Other"];
const ICEBREAKERS = ["Hi! How is your day going?", "What song are you playing on repeat?", "Tea or coffee?"];

export default function ChatRoom({ socket, onClose }) {
  const [status, setStatus] = useState("idle"); // idle | waiting | chatting | ended
  const [stranger, setStranger] = useState(null);
  const [messages, setMessages] = useState([]);
  const [text, setText] = useState("");
  const [typing, setTyping] = useState(false);
  const [notice, setNotice] = useState("");
  const [online, setOnline] = useState(0);
  const [menu, setMenu] = useState(""); // "" | main | report
  const [selected, setSelected] = useState(null);
  const [replyTo, setReplyTo] = useState(null);
  const [seen, setSeen] = useState(null);
  const [seconds, setSeconds] = useState(0);
  const endRef = useRef(null);
  const inputRef = useRef(null);
  const touchX = useRef(0);
  const typingTimer = useRef(null);

  useEffect(() => {
    if (!socket) return undefined;
    const reset = () => {
      setStranger(null);
      setMessages([]);
      setTyping(false);
      setMenu("");
      setSelected(null);
      setReplyTo(null);
      setSeen(null);
    };
    const waiting = () => { reset(); setStatus("waiting"); };
    const failed = ({ message }) => setNotice(message);
    const add = (m, mine) =>
      setMessages((list) => [...list, { id: m.id, text: m.message, replyTo: m.replyTo, mine }]);
    const handlers = {
      "match:searching": waiting,
      "match:waiting": waiting,
      "match:found": ({ stranger: found }) => {
        reset();
        setNotice("");
        setStranger(found);
        setStatus("chatting");
        navigator.vibrate?.(60);
      },
      "match:error": failed,
      "chat:error": failed,
      "chat:message": (m) => {
        setTyping(false);
        add(m, false);
        if (!document.hidden) socket.emit("chat:seen", { id: m.id });
      },
      "chat:message:sent": (m) => {
        add(m, true);
        setText((current) => (current.trim() === m.message ? "" : current));
        setReplyTo(null);
        setNotice("");
      },
      "chat:seen": ({ id }) => setSeen(id),
      "chat:react": ({ id, emoji }) =>
        setMessages((list) => list.map((m) => (m.id === id ? { ...m, theirs: emoji } : m))),
      "chat:typing": ({ isTyping }) => {
        clearTimeout(typingTimer.current);
        setTyping(isTyping);
        typingTimer.current = setTimeout(() => setTyping(false), 1500);
      },
      "chat:ended": () => { setStatus("ended"); setTyping(false); },
      "online:count": ({ count }) => setOnline(Number(count) || 0),
      disconnect: () => { setStatus("ended"); setNotice("Connection lost. Try again in a moment."); }
    };
    Object.entries(handlers).forEach(([e, f]) => socket.on(e, f));
    socket.emit("online:request");
    return () => {
      socket.emit("stranger:stop");
      clearTimeout(typingTimer.current);
      Object.entries(handlers).forEach(([e, f]) => socket.off(e, f));
    };
  }, [socket]);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: "smooth", block: "nearest" });
  }, [messages, typing]);

  const chatting = status === "chatting";

  useEffect(() => {
    if (!chatting) return undefined;
    setSeconds(0);
    const timer = setInterval(() => setSeconds((n) => n + 1), 1000);
    return () => clearInterval(timer);
  }, [chatting, stranger?.id]);

  const clock = `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;

  const next = () => {
    if (!socket?.connected) return setNotice("Still connecting. Try again in a moment.");
    setNotice("");
    socket.emit("stranger:next");
  };

  const sendText = (value) => {
    const message = value.trim();
    if (message && chatting) socket.emit("chat:message", { message, replyTo: replyTo?.id });
  };

  const startReply = (m) => {
    setReplyTo(m);
    setSelected(null);
    inputRef.current?.focus();
  };

  const react = (m, emoji) => {
    const mineNow = m.mineReaction === emoji ? "" : emoji;
    socket.emit("chat:react", { id: m.id, emoji: mineNow });
    setMessages((list) => list.map((x) => (x.id === m.id ? { ...x, mineReaction: mineNow } : x)));
    setSelected(null);
  };

  const post = async (path, body) => {
    setMenu("");
    try {
      const response = await fetch(`${API_BASE_URL}${path}`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${localStorage.getItem("nexora_token")}`
        },
        body: JSON.stringify(body || {})
      });
      const data = await response.json();
      setNotice(data.message);
      return response.ok && data.success;
    } catch {
      setNotice("Request failed. Try again.");
      return false;
    }
  };

  const block = () => post(`/api/users/${stranger.id}/block`);
  const report = async (reason) => {
    if (await post("/api/reports", { reportedUserId: stranger.id, reason })) await block();
  };

  return (
    <div className="cx" role="dialog" aria-label="Stranger chat">
      <div className="cx-screen">
        <header>
          <button className="cx-icon" onClick={onClose} aria-label="Back">‹</button>
          <span className="cx-live">{online.toLocaleString()} online</span>
          {stranger ? <button className="cx-icon" onClick={() => setMenu(menu ? "" : "main")} aria-label="More">⋯</button> : <span />}
          {menu && stranger && (
            <nav>
              {menu === "main" ? (
                <>
                  <button onClick={() => post("/api/friends/requests", { userId: stranger.id })}>Add friend</button>
                  {chatting && <button onClick={() => { socket.emit("stranger:stop"); setMenu(""); }}>End chat</button>}
                  <button onClick={block}>Block</button>
                  <button onClick={() => setMenu("report")}>Report</button>
                </>
              ) : (
                REASONS.map((r) => <button key={r} onClick={() => report(r)}>{r}</button>)
              )}
            </nav>
          )}
        </header>

        <section className={`cx-stage ${status} ${typing ? "talking" : ""}`}>
          <div className="cx-orbit">
            <span className="cx-planet you">You</span>
            <span className="cx-planet them">{chatting ? stranger?.username?.[0]?.toUpperCase() : "?"}</span>
          </div>
          <strong>{chatting ? stranger?.username : status === "waiting" ? "Scanning the sky…" : "Who is out there?"}</strong>
          <small>{typing ? "is typing…" : chatting ? `In orbit for ${clock}` : status === "ended" ? "They drifted away" : "Tap the button to launch"}</small>
        </section>

        <div className="cx-log" aria-live="polite" onClick={() => { setSelected(null); setMenu(""); }}>
          {status === "idle" && <p>Tap Next to meet someone. Never share passwords or money.</p>}
          {chatting && !messages.length && (
            <div className="cx-ice">
              <p>You are connected. Break the ice:</p>
              {ICEBREAKERS.map((line) => <button key={line} onClick={() => sendText(line)}>{line}</button>)}
            </div>
          )}
          {messages.map((m) => {
            const quoted = m.replyTo && messages.find((x) => x.id === m.replyTo);
            return (
              <div key={m.id} className={`cx-msg ${m.mine ? "mine" : ""}`}>
                {quoted && <div className="cx-quote">{quoted.text}</div>}
                <div
                  className="cx-bubble"
                  tabIndex={0}
                  onClick={(e) => { e.stopPropagation(); setSelected(m.id); }}
                  onDoubleClick={() => chatting && react(m, "❤️")}
                  onTouchStart={(e) => { touchX.current = e.touches[0].clientX; }}
                  onTouchEnd={(e) => { if (e.changedTouches[0].clientX - touchX.current > 60) startReply(m); }}
                >
                  {m.text}
                </div>
                {(m.theirs || m.mineReaction) && <span className="cx-badge">{m.theirs}{m.mineReaction}</span>}
                {selected === m.id && chatting && (
                  <div className="cx-actions" onClick={(e) => e.stopPropagation()}>
                    {REACTIONS.map((r) => <button key={r} onClick={() => react(m, r)}>{r}</button>)}
                    <button onClick={() => startReply(m)}>Reply</button>
                  </div>
                )}
                {m.mine && m.id === seen && <small>Seen</small>}
              </div>
            );
          })}
          <span ref={endRef} />
        </div>

        {notice && <p className="cx-notice">{notice}</p>}
        {replyTo && (
          <div className="cx-replying">
            <span>Replying to: {replyTo.text}</span>
            <button onClick={() => setReplyTo(null)} aria-label="Cancel reply">✕</button>
          </div>
        )}

        <form onSubmit={(e) => { e.preventDefault(); sendText(text); }}>
          <button type="button" className="cx-next" onClick={next} aria-label="Next stranger">{chatting ? "Skip" : "Launch"}</button>
          <input
            ref={inputRef}
            value={text}
            maxLength={2000}
            disabled={!chatting}
            placeholder={chatting ? "Say something…" : "Not connected"}
            aria-label="Message"
            onChange={(e) => { setText(e.target.value); socket.emit("chat:typing", { isTyping: true }); }}
          />
          <button className="cx-send" disabled={!chatting || !text.trim()} onPointerDown={(e) => e.preventDefault()} aria-label="Send">↑</button>
        </form>
      </div>
    </div>
  );
}
