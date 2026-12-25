import React, { useEffect, useRef, useState } from "react";
import { API_BASE_URL } from "./config";
import "./chat.css";

export default function ChatRoom({ socket, onClose }) {
  const [status, setStatus] = useState("idle"); // idle | waiting | chatting | ended
  const [stranger, setStranger] = useState(null);
  const [messages, setMessages] = useState([]);
  const [text, setText] = useState("");
  const [typing, setTyping] = useState(false);
  const [notice, setNotice] = useState("");
  const [reporting, setReporting] = useState(false);
  const endRef = useRef(null);
  const typingTimer = useRef(null);

  useEffect(() => {
    if (!socket) return undefined;
    const reset = () => {
      setStranger(null);
      setMessages([]);
      setTyping(false);
      setReporting(false);
    };
    const waiting = () => {
      reset();
      setStatus("waiting");
    };
    const failed = ({ message }) => setNotice(message);
    const handlers = {
      "match:searching": waiting,
      "match:waiting": waiting,
      "match:found": (data) => {
        reset();
        setNotice("");
        setStranger(data.stranger);
        setStatus("chatting");
      },
      "match:error": failed,
      "chat:error": failed,
      "chat:message": (m) => {
        setTyping(false);
        setMessages((list) => [...list, { id: m.id, text: m.message }]);
      },
      "chat:message:sent": (m) => {
        setMessages((list) => [...list, { id: m.id, text: m.message, mine: true }]);
        setText((current) => (current.trim() === m.message ? "" : current));
        setNotice("");
      },
      "chat:typing": ({ isTyping }) => {
        clearTimeout(typingTimer.current);
        setTyping(isTyping);
        typingTimer.current = setTimeout(() => setTyping(false), 1500);
      },
      "chat:ended": () => {
        setStatus("ended");
        setTyping(false);
      },
      disconnect: () => {
        setStatus("ended");
        setNotice("Connection lost. Try again in a moment.");
      }
    };
    Object.entries(handlers).forEach(([e, f]) => socket.on(e, f));
    return () => {
      socket.emit("stranger:stop");
      clearTimeout(typingTimer.current);
      Object.entries(handlers).forEach(([e, f]) => socket.off(e, f));
    };
  }, [socket]);

  useEffect(() => {
    endRef.current?.scrollIntoView({ block: "nearest" });
  }, [messages, typing]);

  const search = (event) => {
    if (!socket?.connected) return setNotice("Still connecting. Try again in a moment.");
    setNotice("");
    socket.emit(event);
  };

  const send = (event) => {
    event.preventDefault();
    const message = text.trim();
    if (message) socket.emit("chat:message", { message });
  };

  const stop = () => {
    socket.emit("stranger:stop");
    setStatus("ended");
  };

  const post = async (path, body) => {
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
    const sent = await post("/api/reports", { reportedUserId: stranger.id, reason });
    if (!sent) return;
    setReporting(false);
    if (await block()) setNotice("Report sent and user blocked.");
  };

  return (
    <div className="chat-overlay" role="dialog" aria-label="Stranger chat">
      <div className="chat-box">
        <header>
          <strong>{stranger?.username || "NEXORA chat"}</strong>
          {stranger && (
            <>
              <button onClick={() => setReporting(!reporting)}>Report</button>
              <button onClick={block}>Block</button>
            </>
          )}
          <button onClick={onClose}>Close</button>
        </header>

        {reporting && (
          <div className="chat-report">
            {["Harassment", "Spam", "Inappropriate content", "Fake account", "Underage user", "Other"].map((reason) => (
              <button key={reason} onClick={() => report(reason)}>{reason}</button>
            ))}
          </div>
        )}

        <div className="chat-log" aria-live="polite">
          {status === "idle" && <p>Be kind, and never share passwords or money.</p>}
          {status === "waiting" && <p>Looking for someone to talk to…</p>}
          {messages.map((m) => (
            <div key={m.id} className={m.mine ? "mine" : "theirs"}>{m.text}</div>
          ))}
          {typing && <p>{stranger?.username} is typing…</p>}
          {status === "ended" && <p>This chat has ended.</p>}
          <span ref={endRef} />
        </div>

        {notice && <p className="chat-notice">{notice}</p>}

        <footer>
          {status === "chatting" ? (
            <>
              <form onSubmit={send}>
                <input
                  value={text}
                  maxLength={2000}
                  placeholder="Write a message"
                  aria-label="Message"
                  onChange={(e) => {
                    setText(e.target.value);
                    socket.emit("chat:typing", { isTyping: true });
                  }}
                />
                <button>Send</button>
              </form>
              <button onClick={() => search("stranger:next")}>Next</button>
              <button onClick={stop}>Stop</button>
            </>
          ) : status === "waiting" ? (
            <button onClick={stop}>Cancel search</button>
          ) : (
            <button onClick={() => search("stranger:find")}>Find a stranger</button>
          )}
        </footer>
      </div>
    </div>
  );
}
