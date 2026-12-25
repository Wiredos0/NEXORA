import React, { useEffect, useRef, useState } from "react";
import "./chat.css";

export default function ChatRoom({ socket, onClose }) {
  const [status, setStatus] = useState("idle"); // idle | waiting | chatting | ended
  const [partner, setPartner] = useState("");
  const [messages, setMessages] = useState([]);
  const [text, setText] = useState("");
  const [typing, setTyping] = useState(false);
  const [notice, setNotice] = useState("");
  const [reporting, setReporting] = useState(false);
  const endRef = useRef(null);
  const typingTimer = useRef(null);

  useEffect(() => {
    if (!socket) return undefined;
    const handlers = {
      "chat:waiting": () => setStatus("waiting"),
      "chat:matched": ({ name }) => {
        setPartner(name);
        setMessages([]);
        setNotice("");
        setStatus("chatting");
      },
      "chat:message": (message) => {
        setTyping(false);
        setMessages((list) => [...list, message]);
      },
      "chat:typing": () => {
        setTyping(true);
        clearTimeout(typingTimer.current);
        typingTimer.current = setTimeout(() => setTyping(false), 1500);
      },
      "chat:ended": () => {
        setStatus("ended");
        setTyping(false);
        setReporting(false);
      },
      "chat:notice": setNotice,
      disconnect: () => {
        setStatus("ended");
        setNotice("Connection lost. Try again in a moment.");
      }
    };
    Object.entries(handlers).forEach(([e, f]) => socket.on(e, f));
    return () => {
      socket.emit("chat:leave");
      clearTimeout(typingTimer.current);
      Object.entries(handlers).forEach(([e, f]) => socket.off(e, f));
    };
  }, [socket]);

  useEffect(() => {
    endRef.current?.scrollIntoView({ block: "nearest" });
  }, [messages, typing]);

  const find = () => {
    if (!socket?.connected) return setNotice("Still connecting. Try again in a moment.");
    setNotice("");
    setMessages([]);
    setReporting(false);
    socket.emit("chat:find");
  };

  const send = (event) => {
    event.preventDefault();
    const value = text.trim();
    if (!value || status !== "chatting") return;
    socket.emit("chat:message", value, (result) => {
      if (!result?.ok) return setNotice(result?.message || "Message not sent.");
      setMessages((list) => [...list, result.message]);
      setText((current) => (current.trim() === value ? "" : current));
      setNotice("");
    });
  };

  const stop = () => {
    socket.emit("chat:leave");
    setStatus("ended");
  };

  return (
    <div className="chat-overlay" role="dialog" aria-label="Stranger chat">
      <div className="chat-box">
        <header>
          <strong>{status === "chatting" ? partner : "NEXORA chat"}</strong>
          {status === "chatting" && (
            <>
              <button onClick={() => setReporting(!reporting)}>Report</button>
              <button onClick={() => socket.emit("chat:block")}>Block</button>
            </>
          )}
          <button onClick={onClose}>Close</button>
        </header>

        {reporting && (
          <div className="chat-report">
            {["Harassment", "Sexual content", "Seems under 18", "Spam or scam"].map((reason) => (
              <button key={reason} onClick={() => socket.emit("chat:report", reason)}>{reason}</button>
            ))}
          </div>
        )}

        <div className="chat-log" aria-live="polite">
          {status === "idle" && <p>Be kind, and never share passwords or money.</p>}
          {status === "waiting" && <p>Looking for someone to talk to…</p>}
          {messages.map((m) => (
            <div key={m.id} className={m.from === "me" ? "mine" : "theirs"}>{m.text}</div>
          ))}
          {typing && <p>{partner} is typing…</p>}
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
                  maxLength={500}
                  placeholder="Write a message"
                  aria-label="Message"
                  onChange={(e) => {
                    setText(e.target.value);
                    socket.emit("chat:typing");
                  }}
                />
                <button>Send</button>
              </form>
              <button onClick={find}>Next</button>
              <button onClick={stop}>Stop</button>
            </>
          ) : status === "waiting" ? (
            <button onClick={stop}>Cancel search</button>
          ) : (
            <button onClick={find}>Find a stranger</button>
          )}
        </footer>
      </div>
    </div>
  );
}
