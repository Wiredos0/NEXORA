
import React, { useEffect, useRef, useState } from "react";
import {
  ArrowRight, ArrowUpRight, MessageCircle, Sparkles,
  ShieldCheck, Globe2, Lock, Users, Orbit, RefreshCw,
  X, Eye, EyeOff, Mail, User, Calendar, LogOut,
  CheckCircle2, AlertCircle, Loader2, Send, SkipForward,
  Search, Wifi, WifiOff, Smile, MessageSquare
} from "lucide-react";

import { io } from "socket.io-client";
import { API_BASE_URL } from "./config";

// =====================================
// FEATURES
// =====================================

const features = [
  {
    icon: Globe2,
    title: "Meet Beyond Borders",
    description: "Discover interesting people from different places, cultures and backgrounds.",
    color: "purple"
  },
  {
    icon: MessageCircle,
    title: "Conversations That Flow",
    description: "Enjoy smooth, instant messaging and meaningful conversations.",
    color: "blue"
  },
  {
    icon: Sparkles,
    title: "Find Your Connection",
    description: "Meet strangers who share your interests and curiosity.",
    color: "pink"
  },
  {
    icon: ShieldCheck,
    title: "Your Safety Matters",
    description: "Privacy controls, blocking and reporting are part of the experience.",
    color: "green"
  }
];

function App() {
  const [backendStatus, setBackendStatus] = useState("checking");
  const [databaseStatus, setDatabaseStatus] = useState("checking");
  const [lastChecked, setLastChecked] = useState("");

  const [authMode, setAuthMode] = useState(null);
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [authMessage, setAuthMessage] = useState(null);

  const [currentUser, setCurrentUser] = useState(null);
  const [token, setToken] = useState(
    () => localStorage.getItem("nexora_token") || ""
  );

  const [formData, setFormData] = useState({
    username: "",
    email: "",
    password: "",
    dateOfBirth: ""
  });

  // =====================================
  // CHAT STATE
  // =====================================

  const socketRef = useRef(null);
  const messagesEndRef = useRef(null);
  const typingTimeoutRef = useRef(null);

  const [socketStatus, setSocketStatus] = useState("disconnected");
  const [matchStatus, setMatchStatus] = useState("idle");
  const [stranger, setStranger] = useState(null);
  const [messages, setMessages] = useState([]);
  const [messageInput, setMessageInput] = useState("");
  const [strangerTyping, setStrangerTyping] = useState(false);
  const [chatNotice, setChatNotice] = useState("");
  const [chatError, setChatError] = useState("");

  // =====================================
  // BACKEND CONNECTION
  // =====================================

  const checkBackend = async () => {
    setBackendStatus("checking");
    setDatabaseStatus("checking");

    try {
      const response = await fetch(`${API_BASE_URL}/api/health`);
      const data = await response.json();

      if (!response.ok || !data.success) {
        throw new Error("Backend unavailable");
      }

      setBackendStatus("online");
      setDatabaseStatus(data.database || "unknown");
    } catch (error) {
      console.error("NEXORA Backend Error:", error);
      setBackendStatus("offline");
      setDatabaseStatus("offline");
    }

    setLastChecked(new Date().toLocaleTimeString());
  };

  useEffect(() => {
    checkBackend();
  }, []);

  // =====================================
  // LOAD EXISTING SESSION
  // =====================================

  useEffect(() => {
    const loadProfile = async () => {
      if (!token) {
        setCurrentUser(null);
        return;
      }

      try {
        const response = await fetch(`${API_BASE_URL}/api/auth/me`, {
          headers: {
            Authorization: `Bearer ${token}`
          }
        });

        const data = await response.json();

        if (!response.ok || !data.success) {
          throw new Error("Session expired");
        }

        setCurrentUser(data.user);
      } catch (error) {
        localStorage.removeItem("nexora_token");
        setToken("");
        setCurrentUser(null);
      }
    };

    loadProfile();
  }, [token]);

  // =====================================
  // SOCKET.IO CONNECTION
  // =====================================

  useEffect(() => {
    if (!token || !currentUser) {
      if (socketRef.current) {
        socketRef.current.disconnect();
        socketRef.current = null;
      }

      setSocketStatus("disconnected");
      return;
    }

    const socket = io(API_BASE_URL, {
      auth: { token },
      transports: ["websocket", "polling"],
      reconnection: true,
      reconnectionAttempts: 10,
      reconnectionDelay: 1500
    });

    socketRef.current = socket;

    socket.on("connect", () => {
      setSocketStatus("connected");
      setChatError("");
    });

    socket.on("connect_error", (error) => {
      console.error("NEXORA Socket Error:", error.message);
      setSocketStatus("disconnected");
      setChatError("Unable to connect to chat. Please try again.");
    });

    socket.on("disconnect", () => {
      setSocketStatus("disconnected");
      setStrangerTyping(false);
    });

    socket.on("match:searching", (data) => {
      setMatchStatus("searching");
      setChatNotice(data?.message || "Searching for someone...");
      setChatError("");
    });

    socket.on("match:waiting", (data) => {
      setMatchStatus("searching");
      setChatNotice(data?.message || "You're in the waiting queue...");
    });

    socket.on("match:found", (data) => {
      if (!data?.stranger) return;

      setStranger(data.stranger);
      setMatchStatus("matched");
      setMessages([]);
      setMessageInput("");
      setStrangerTyping(false);
      setChatNotice("You've been connected with someone new!");
      setChatError("");

      setTimeout(() => {
        document.getElementById("live-chat")?.scrollIntoView({
          behavior: "smooth",
          block: "center"
        });
      }, 150);
    });

    socket.on("match:stopped", (data) => {
      setMatchStatus("idle");
      setStranger(null);
      setChatNotice(data?.message || "Search stopped.");
      setStrangerTyping(false);
    });

    socket.on("match:error", (data) => {
      setChatError(data?.message || "Unable to find a match.");
    });

    // Incoming message
    socket.on("chat:message", (data) => {
      if (!data?.id) return;

      setMessages((previous) => {
        if (previous.some((message) => message.id === data.id)) {
          return previous;
        }

        return [...previous, data];
      });

      setStrangerTyping(false);
    });

    // Message confirmation
    socket.on("chat:message:sent", (data) => {
      if (!data?.id) return;

      setMessages((previous) => {
        if (previous.some((message) => message.id === data.id)) {
          return previous;
        }

        return [...previous, data];
      });
    });

    socket.on("chat:typing", (data) => {
      setStrangerTyping(Boolean(data?.isTyping));
    });

    socket.on("chat:ended", (data) => {
      setMatchStatus("idle");
      setStranger(null);
      setStrangerTyping(false);
      setMessageInput("");

      if (data?.reason === "stranger_disconnected") {
        setChatNotice("The stranger has disconnected.");
      } else if (data?.reason === "next") {
        setChatNotice("The conversation has ended.");
      } else {
        setChatNotice("This conversation has ended.");
      }
    });

    socket.on("chat:error", (data) => {
      setChatError(data?.message || "Unable to send message.");
    });

    return () => {
      socket.removeAllListeners();
      socket.disconnect();

      if (socketRef.current === socket) {
        socketRef.current = null;
      }
    };
  }, [token, currentUser]);

  // =====================================
  // AUTO SCROLL CHAT
  // =====================================

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({
      behavior: "smooth",
      block: "end"
    });
  }, [messages, strangerTyping]);

  // =====================================
  // MATCHING CONTROLS
  // =====================================

  const findStranger = () => {
    if (!currentUser || !token) {
      openAuth("login");
      return;
    }

    const socket = socketRef.current;

    if (!socket || !socket.connected) {
      setChatError("Chat server is not connected. Please wait and try again.");
      return;
    }

    setStranger(null);
    setMessages([]);
    setMessageInput("");
    setChatError("");
    setChatNotice("Looking for someone...");
    setStrangerTyping(false);
    setMatchStatus("searching");

    socket.emit("stranger:find");
  };

  const stopSearching = () => {
    socketRef.current?.emit("stranger:stop");
    setMatchStatus("idle");
    setStranger(null);
    setChatNotice("Search stopped.");
  };

  const nextStranger = () => {
    const socket = socketRef.current;

    if (!socket || !socket.connected) {
      setChatError("Chat server is disconnected.");
      return;
    }

    setMessages([]);
    setStranger(null);
    setStrangerTyping(false);
    setMessageInput("");
    setChatError("");
    setChatNotice("Finding your next connection...");
    setMatchStatus("searching");

    socket.emit("stranger:next");
  };

  // =====================================
  // CHAT MESSAGES
  // =====================================

  const sendMessage = (event) => {
    event.preventDefault();

    const message = messageInput.trim();
    const socket = socketRef.current;

    if (!message || !socket || !socket.connected) return;
    if (matchStatus !== "matched" || !stranger) return;

    if (message.length > 2000) {
      setChatError("Message cannot exceed 2000 characters.");
      return;
    }

    socket.emit("chat:message", { message });

    socket.emit("chat:typing", { isTyping: false });

    setMessageInput("");
    setChatError("");
  };

  const handleMessageInput = (event) => {
    const value = event.target.value;

    setMessageInput(value);

    const socket = socketRef.current;

    if (!socket || !socket.connected || matchStatus !== "matched") {
      return;
    }

    socket.emit("chat:typing", {
      isTyping: value.trim().length > 0
    });

    clearTimeout(typingTimeoutRef.current);

    typingTimeoutRef.current = setTimeout(() => {
      socket.emit("chat:typing", { isTyping: false });
    }, 1200);
  };

  // =====================================
  // AUTH FORM
  // =====================================

  const handleInputChange = (event) => {
    const { name, value } = event.target;

    setFormData((previous) => ({
      ...previous,
      [name]: value
    }));

    setAuthMessage(null);
  };

  const openAuth = (mode) => {
    setAuthMode(mode);
    setAuthMessage(null);
    setShowPassword(false);

    setFormData({
      username: "",
      email: "",
      password: "",
      dateOfBirth: ""
    });
  };

  const closeAuth = () => {
    if (loading) return;
    setAuthMode(null);
    setAuthMessage(null);
  };

  // =====================================
  // AUTHENTICATION
  // =====================================

  const handleAuthentication = async (event) => {
    event.preventDefault();

    if (loading) return;

    setLoading(true);
    setAuthMessage(null);

    try {
      const isRegister = authMode === "register";

      const endpoint = isRegister
        ? "/api/auth/register"
        : "/api/auth/login";

      const payload = isRegister
        ? {
            username: formData.username,
            email: formData.email,
            password: formData.password,
            dateOfBirth: formData.dateOfBirth
          }
        : {
            email: formData.email,
            password: formData.password
          };

      const response = await fetch(`${API_BASE_URL}${endpoint}`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json"
        },
        body: JSON.stringify(payload)
      });

      const data = await response.json();

      if (!response.ok || !data.success) {
        throw new Error(data.message || "Something went wrong.");
      }

      if (!data.token || !data.user) {
        throw new Error("Invalid server response.");
      }

      localStorage.setItem("nexora_token", data.token);

      setToken(data.token);
      setCurrentUser(data.user);

      setAuthMessage({
        type: "success",
        text: data.message || "Authentication successful!"
      });

      setTimeout(() => {
        setAuthMode(null);
        setAuthMessage(null);
      }, 900);

    } catch (error) {
      setAuthMessage({
        type: "error",
        text: error.message || "Unable to connect to NEXORA."
      });
    } finally {
      setLoading(false);
    }
  };

  // =====================================
  // LOGOUT
  // =====================================

  const handleLogout = () => {
    socketRef.current?.emit("stranger:stop");
    socketRef.current?.disconnect();
    socketRef.current = null;

    clearTimeout(typingTimeoutRef.current);

    localStorage.removeItem("nexora_token");

    setToken("");
    setCurrentUser(null);
    setAuthMode(null);
    setAuthMessage(null);

    setMatchStatus("idle");
    setStranger(null);
    setMessages([]);
    setMessageInput("");
    setStrangerTyping(false);
    setChatNotice("");
    setChatError("");
  };

  // =====================================
  // AUTH MODAL
  // =====================================

  const renderAuthModal = () => {
    if (!authMode) return null;

    const isRegister = authMode === "register";

    return (
      <div
        className="nex-auth-overlay"
        onMouseDown={(event) => {
          if (event.target === event.currentTarget) closeAuth();
        }}
      >
        <div className="nex-auth-modal">
          <button
            type="button"
            className="nex-auth-close"
            onClick={closeAuth}
            disabled={loading}
            aria-label="Close"
          >
            <X size={21} />
          </button>

          <div className="nex-auth-brand">
            <div className="nex-auth-logo">
              <Orbit size={29} />
            </div>
            <span>NEXORA<span className="brand-dot">.</span></span>
          </div>

          <div className="nex-auth-heading">
            <span className="section-label">
              {isRegister ? "YOUR JOURNEY BEGINS" : "WELCOME BACK"}
            </span>

            <h2>
              {isRegister ? (
                <>Create your <span className="gradient-text">account.</span></>
              ) : (
                <>Welcome <span className="gradient-text">back.</span></>
              )}
            </h2>

            <p>
              {isRegister
                ? "Join a world of conversations and unexpected connections."
                : "Your next conversation is waiting for you."}
            </p>
          </div>

          <form className="nex-auth-form" onSubmit={handleAuthentication}>
            {isRegister && (
              <div className="nex-auth-field">
                <label htmlFor="nex-username">Username</label>

                <div className="nex-auth-input-wrap">
                  <User size={18} />
                  <input
                    id="nex-username"
                    name="username"
                    type="text"
                    placeholder="Choose a username"
                    value={formData.username}
                    onChange={handleInputChange}
                    minLength={3}
                    maxLength={20}
                    pattern="[A-Za-z0-9_]{3,20}"
                    autoComplete="username"
                    autoCapitalize="none"
                    spellCheck={false}
                    required
                  />
                </div>

                <small>3-20 characters · Letters, numbers and _</small>
              </div>
            )}

            <div className="nex-auth-field">
              <label htmlFor="nex-email">Email Address</label>

              <div className="nex-auth-input-wrap">
                <Mail size={18} />
                <input
                  id="nex-email"
                  name="email"
                  type="email"
                  placeholder="Enter your email"
                  value={formData.email}
                  onChange={handleInputChange}
                  maxLength={254}
                  autoComplete="email"
                  autoCapitalize="none"
                  spellCheck={false}
                  required
                />
              </div>
            </div>

            {isRegister && (
              <div className="nex-auth-field">
                <label htmlFor="nex-dob">Date of Birth</label>

                <div className="nex-auth-input-wrap">
                  <Calendar size={18} />
                  <input
                    id="nex-dob"
                    name="dateOfBirth"
                    type="date"
                    value={formData.dateOfBirth}
                    onChange={handleInputChange}
                    max={new Date().toISOString().slice(0, 10)}
                    required
                  />
                </div>

                <small className="nex-auth-age-note">
                  <ShieldCheck size={13} />
                  NEXORA is exclusively for adults aged 18+.
                </small>
              </div>
            )}

            <div className="nex-auth-field">
              <label htmlFor="nex-password">Password</label>

              <div className="nex-auth-input-wrap">
                <Lock size={18} />

                <input
                  id="nex-password"
                  name="password"
                  type={showPassword ? "text" : "password"}
                  placeholder={isRegister ? "Create a strong password" : "Enter your password"}
                  value={formData.password}
                  onChange={handleInputChange}
                  minLength={8}
                  maxLength={72}
                  autoComplete={isRegister ? "new-password" : "current-password"}
                  required
                />

                <button
                  type="button"
                  className="nex-password-toggle"
                  onClick={() => setShowPassword((previous) => !previous)}
                  aria-label="Toggle password visibility"
                >
                  {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
                </button>
              </div>

              {isRegister && <small>Use at least 8 characters.</small>}
            </div>

            {authMessage && (
              <div className={`nex-auth-message ${authMessage.type}`} role="alert">
                {authMessage.type === "success"
                  ? <CheckCircle2 size={18} />
                  : <AlertCircle size={18} />}
                <span>{authMessage.text}</span>
              </div>
            )}

            <button type="submit" className="nex-auth-submit" disabled={loading}>
              {loading ? (
                <>
                  <Loader2 className="nex-spin" size={19} />
                  Please wait...
                </>
              ) : (
                <>
                  {isRegister ? "Create My Account" : "Sign In"}
                  <ArrowRight size={18} />
                </>
              )}
            </button>
          </form>

          <div className="nex-auth-switch">
            {isRegister ? (
              <>
                Already have an account?
                <button type="button" onClick={() => openAuth("login")} disabled={loading}>
                  Sign in
                </button>
              </>
            ) : (
              <>
                New to NEXORA?
                <button type="button" onClick={() => openAuth("register")} disabled={loading}>
                  Create account
                </button>
              </>
            )}
          </div>

          <div className="nex-auth-security">
            <ShieldCheck size={15} />
            Secure authentication · 18+ community
          </div>
        </div>
      </div>
    );
  };

  // =====================================
  // MAIN UI
  // =====================================

  return (
    <div className="app-shell">

      <style>{`
        .nex-auth-overlay {
          position:fixed; inset:0; z-index:9999;
          display:flex; align-items:center; justify-content:center;
          padding:18px; overflow-y:auto;
          background:rgba(5,5,18,.78);
          backdrop-filter:blur(16px);
          animation:nexFadeIn .25s ease;
        }

        .nex-auth-modal {
          position:relative; width:100%; max-width:465px;
          max-height:calc(100dvh - 36px); overflow-y:auto;
          padding:32px; border:1px solid rgba(255,255,255,.12);
          border-radius:25px;
          background:linear-gradient(145deg,#17152c,#0d1020);
          box-shadow:0 30px 100px rgba(0,0,0,.55);
          color:#fff; animation:nexModalIn .35s ease;
          overscroll-behavior:contain;
        }

        .nex-auth-close {
          position:absolute; top:18px; right:18px;
          width:37px; height:37px; border:1px solid rgba(255,255,255,.12);
          border-radius:12px; background:rgba(255,255,255,.06);
          color:#fff; display:grid; place-items:center; cursor:pointer;
        }

        .nex-auth-brand {
          display:flex; align-items:center; gap:11px;
          font-size:21px; font-weight:800; letter-spacing:1.5px;
          margin-bottom:32px;
        }

        .nex-auth-logo {
          width:43px; height:43px; display:grid; place-items:center;
          border-radius:14px; color:#c5a5ff;
          background:linear-gradient(135deg,#5433a4,#222c68);
          box-shadow:0 0 25px rgba(147,93,255,.22);
        }

        .nex-auth-heading { margin-bottom:25px; }
        .nex-auth-heading h2 {
          font-size:clamp(27px,6vw,34px); line-height:1.2;
          margin:10px 0; letter-spacing:-1px;
        }
        .nex-auth-heading p {
          color:#a8a8c0; font-size:14px; line-height:1.7; margin:0;
        }

        .nex-auth-form { display:flex; flex-direction:column; gap:17px; }
        .nex-auth-field { display:flex; flex-direction:column; gap:8px; }
        .nex-auth-field label { font-size:13px; font-weight:650; color:#e4e2f2; }

        .nex-auth-input-wrap {
          min-height:51px; display:flex; align-items:center; gap:11px;
          padding:0 14px; border:1px solid rgba(255,255,255,.12);
          border-radius:13px; background:rgba(255,255,255,.045);
          color:#9c8bd1; transition:.2s;
        }

        .nex-auth-input-wrap:focus-within {
          border-color:#9270ed; background:rgba(139,92,246,.08);
          box-shadow:0 0 0 3px rgba(139,92,246,.10);
        }

        .nex-auth-input-wrap input {
          width:100%; min-width:0; border:none; outline:none;
          background:transparent; color:#fff; font-size:14px;
          font-family:inherit; appearance:none;
        }

        .nex-auth-input-wrap input::placeholder { color:#77758e; }
        .nex-auth-input-wrap input[type="date"] { color-scheme:dark; }
        .nex-auth-field small { color:#8988a3; font-size:11px; line-height:1.5; }
        .nex-auth-age-note { display:flex; align-items:center; gap:5px; color:#b8a5f8!important; }

        .nex-password-toggle {
          display:grid; place-items:center; flex-shrink:0;
          padding:5px; border:none; background:transparent;
          color:#a8a4c0; cursor:pointer;
        }

        .nex-auth-submit {
          min-height:53px; display:flex; align-items:center;
          justify-content:center; gap:11px; margin-top:5px;
          border:none; border-radius:14px;
          background:linear-gradient(100deg,#7651d6,#a35de8);
          color:white; font-size:14px; font-weight:750;
          cursor:pointer; box-shadow:0 8px 25px rgba(127,79,218,.25);
        }

        .nex-auth-submit:disabled { opacity:.65; cursor:not-allowed; }

        .nex-auth-message {
          display:flex; align-items:flex-start; gap:9px;
          padding:12px; border-radius:11px; font-size:12px; line-height:1.5;
        }

        .nex-auth-message.success {
          color:#8de4b3; background:rgba(34,197,94,.10);
          border:1px solid rgba(34,197,94,.2);
        }

        .nex-auth-message.error {
          color:#ff9baf; background:rgba(239,68,68,.10);
          border:1px solid rgba(239,68,68,.2);
        }

        .nex-auth-switch {
          display:flex; align-items:center; justify-content:center;
          flex-wrap:wrap; gap:6px; margin-top:24px;
          color:#a5a3bb; font-size:12px;
        }

        .nex-auth-switch button {
          padding:3px; border:none; background:transparent;
          color:#c2a0ff; font-size:12px; font-weight:750; cursor:pointer;
        }

        .nex-auth-security {
          display:flex; align-items:center; justify-content:center;
          gap:7px; margin-top:23px; padding-top:18px;
          border-top:1px solid rgba(255,255,255,.08);
          color:#8887a3; font-size:11px;
        }

        .nex-spin { animation:nexSpin 1s linear infinite; }
        @keyframes nexFadeIn { from{opacity:0} to{opacity:1} }
        @keyframes nexModalIn {
          from{opacity:0;transform:translateY(18px) scale(.97)}
          to{opacity:1;transform:translateY(0) scale(1)}
        }
        @keyframes nexSpin { to{transform:rotate(360deg)} }

        .nex-user-menu { display:flex; align-items:center; gap:10px; }
        .nex-user-name {
          max-width:115px; overflow:hidden; text-overflow:ellipsis;
          white-space:nowrap; color:#e5dafa; font-size:13px; font-weight:700;
        }

        .nex-user-avatar,.nex-profile-avatar {
          display:grid; place-items:center; border-radius:50%;
          background:linear-gradient(135deg,#7651d6,#b36bea);
          color:white; font-weight:800;
        }

        .nex-user-avatar { width:34px; height:34px; }
        .nex-logout {
          display:flex; align-items:center; gap:6px; padding:9px 12px;
          border:1px solid rgba(255,255,255,.13); border-radius:10px;
          background:rgba(255,255,255,.05); color:#d6cce9;
          font-size:12px; cursor:pointer;
        }

        .nex-profile-card {
          display:flex; align-items:center; gap:16px;
          max-width:600px; margin:25px auto; padding:20px;
          border:1px solid rgba(255,255,255,.12); border-radius:17px;
          background:rgba(255,255,255,.045);
        }

        .nex-profile-avatar { width:55px; height:55px; flex-shrink:0; font-size:23px; }
        .nex-profile-info { min-width:0; flex:1; }
        .nex-profile-info strong { color:white; font-size:16px; }
        .nex-profile-info p {
          margin:5px 0 0; color:#aaa5c0; font-size:12px; overflow-wrap:anywhere;
        }

        /* LIVE CHAT */

        .nex-chat-wrap {
          width:min(900px,calc(100% - 30px));
          margin:25px auto 45px;
          border:1px solid rgba(177,142,255,.19);
          border-radius:22px;
          overflow:hidden;
          background:linear-gradient(145deg,rgba(25,22,48,.97),rgba(12,15,31,.98));
          box-shadow:0 20px 70px rgba(0,0,0,.25);
          color:#fff;
        }

        .nex-chat-header {
          display:flex; align-items:center; justify-content:space-between;
          gap:12px; padding:18px 20px;
          border-bottom:1px solid rgba(255,255,255,.08);
          background:rgba(255,255,255,.025);
        }

        .nex-chat-heading {
          display:flex; align-items:center; gap:12px; min-width:0;
        }

        .nex-chat-avatar {
          width:43px; height:43px; flex-shrink:0;
          display:grid; place-items:center; border-radius:50%;
          background:linear-gradient(135deg,#7651d6,#b36bea);
          font-size:18px; font-weight:800;
        }

        .nex-chat-heading strong { display:block; font-size:14px; }
        .nex-chat-heading small {
          display:block; margin-top:4px; color:#aaa5c0; font-size:11px;
        }

        .nex-chat-online {
          display:inline-block; width:7px; height:7px;
          margin-right:5px; border-radius:50%; background:#54d99a;
          box-shadow:0 0 9px #54d99a;
        }

        .nex-chat-connection {
          display:flex; align-items:center; gap:6px;
          color:#9f9bb8; font-size:11px; white-space:nowrap;
        }

        .nex-chat-body {
          height:390px; overflow-y:auto; padding:20px;
          display:flex; flex-direction:column; gap:12px;
          background:
            radial-gradient(circle at 20% 20%,rgba(126,87,194,.08),transparent 40%),
            radial-gradient(circle at 80% 80%,rgba(73,93,180,.07),transparent 40%);
        }

        .nex-chat-empty {
          min-height:100%; display:flex; flex-direction:column;
          justify-content:center; align-items:center; text-align:center;
          color:#a9a4bf; gap:10px; padding:20px;
        }

        .nex-chat-empty-icon {
          width:65px; height:65px; display:grid; place-items:center;
          border-radius:22px; color:#c5a5ff;
          background:rgba(151,111,245,.13);
          border:1px solid rgba(177,142,255,.16);
          margin-bottom:5px;
        }

        .nex-chat-empty strong { color:#f0eaff; font-size:16px; }
        .nex-chat-empty p { max-width:310px; margin:0; font-size:12px; line-height:1.7; }

        .nex-chat-message {
          max-width:78%; display:flex; flex-direction:column;
          gap:5px; animation:nexMessageIn .2s ease;
        }

        .nex-chat-message.mine { align-self:flex-end; align-items:flex-end; }
        .nex-chat-message.theirs { align-self:flex-start; align-items:flex-start; }

        .nex-chat-bubble {
          padding:11px 14px; border-radius:16px;
          font-size:13px; line-height:1.6;
          overflow-wrap:anywhere; white-space:pre-wrap;
        }

        .nex-chat-message.mine .nex-chat-bubble {
          border-bottom-right-radius:5px;
          background:linear-gradient(120deg,#704bd0,#9658d8);
          color:white;
        }

        .nex-chat-message.theirs .nex-chat-bubble {
          border:1px solid rgba(255,255,255,.08);
          border-bottom-left-radius:5px;
          background:rgba(255,255,255,.075);
          color:#eeeaf9;
        }

        .nex-chat-time { color:#85819c; font-size:9px; padding:0 4px; }

        .nex-typing {
          align-self:flex-start; padding:10px 13px;
          border-radius:14px; background:rgba(255,255,255,.07);
          color:#b7a9d9; font-size:11px;
        }

        .nex-typing span { animation:nexBlink 1s infinite; }
        @keyframes nexBlink { 50%{opacity:.25} }

        @keyframes nexMessageIn {
          from{opacity:0;transform:translateY(6px)}
          to{opacity:1;transform:translateY(0)}
        }

        .nex-chat-error {
          margin:0 16px; padding:10px 12px;
          border-radius:10px; color:#ff9eae;
          background:rgba(239,68,68,.09);
          border:1px solid rgba(239,68,68,.17);
          font-size:11px;
        }

        .nex-chat-notice {
          margin:0 16px; padding:9px 12px;
          border-radius:10px; color:#c5b5ee;
          background:rgba(139,92,246,.08); font-size:11px;
          text-align:center;
        }

        .nex-chat-input-area {
          padding:14px 16px 16px;
          border-top:1px solid rgba(255,255,255,.08);
          background:rgba(255,255,255,.02);
        }

        .nex-chat-form {
          display:flex; align-items:center; gap:9px;
          padding:6px 7px 6px 14px;
          border:1px solid rgba(255,255,255,.12);
          border-radius:14px; background:rgba(255,255,255,.045);
        }

        .nex-chat-form:focus-within { border-color:rgba(164,127,255,.6); }

        .nex-chat-form input {
          flex:1; min-width:0; height:40px;
          border:none; outline:none; background:transparent;
          color:white; font:inherit; font-size:13px;
        }

        .nex-chat-form input::placeholder { color:#77738e; }

        .nex-chat-send {
          width:39px; height:39px; flex-shrink:0;
          display:grid; place-items:center; border:0;
          border-radius:11px; color:white;
          background:linear-gradient(135deg,#7651d6,#a35de8);
          cursor:pointer;
        }

        .nex-chat-send:disabled { opacity:.35; cursor:not-allowed; }

        .nex-chat-actions {
          display:flex; align-items:center; justify-content:space-between;
          flex-wrap:wrap; gap:10px; margin-top:13px;
        }

        .nex-chat-hint { color:#77738e; font-size:10px; }

        .nex-chat-action-buttons { display:flex; gap:8px; }

        .nex-chat-action {
          display:flex; align-items:center; justify-content:center;
          gap:6px; min-height:37px; padding:0 12px;
          border:1px solid rgba(255,255,255,.12);
          border-radius:10px; color:#d9d0ed;
          background:rgba(255,255,255,.05);
          font-size:11px; font-weight:650; cursor:pointer;
        }

        .nex-chat-action.primary {
          border:0; color:white;
          background:linear-gradient(110deg,#7651d6,#a35de8);
        }

        .nex-chat-action:disabled { opacity:.4; cursor:not-allowed; }

        .nex-discover-button {
          display:inline-flex; align-items:center; justify-content:center;
          gap:9px; padding:13px 21px; border:0;
          border-radius:12px; color:white; font-weight:750;
          background:linear-gradient(110deg,#7651d6,#a35de8);
          cursor:pointer; box-shadow:0 8px 25px rgba(127,79,218,.2);
        }

        .nex-discover-button:disabled { opacity:.5; cursor:not-allowed; }

        .nex-socket-label {
          display:flex; align-items:center; gap:6px;
          color:#a7a1bf; font-size:11px; margin-top:10px;
        }

        @media(max-width:520px) {
          .nex-auth-modal { padding:25px 20px; border-radius:20px; }
          .nex-auth-brand { margin-bottom:25px; }
          .nex-user-name { display:none; }
          .nex-profile-card { margin:20px 12px; padding:15px; }
          .nex-logout { padding:8px; }
          .nex-chat-wrap { width:calc(100% - 20px); margin:20px auto 35px; border-radius:17px; }
          .nex-chat-header { padding:14px; }
          .nex-chat-body { height:55vh; min-height:300px; padding:14px; }
          .nex-chat-message { max-width:88%; }
          .nex-chat-actions { align-items:flex-start; flex-direction:column; }
          .nex-chat-action-buttons { width:100%; }
          .nex-chat-action { flex:1; }
        }
      `}</style>

      <div className="ambient ambient-one" />
      <div className="ambient ambient-two" />

      {/* NAVIGATION */}

      <nav className="navbar">
        <a href="#home" className="brand">
          <span className="brand-icon"><Orbit size={23} /></span>
          <span>NEXORA<span className="brand-dot">.</span></span>
        </a>

        <div className="nav-links">
          <a href="#home">Home</a>
          <a href="#discover">Discover</a>
          <a href="#features">Features</a>
          <a href="#safety">Safety</a>
        </div>

        {currentUser ? (
          <div className="nex-user-menu">
            <span className="nex-user-avatar">
              {currentUser.username?.charAt(0).toUpperCase()}
            </span>

            <span className="nex-user-name">{currentUser.username}</span>

            <button className="nex-logout" onClick={handleLogout}>
              <LogOut size={15} /> Logout
            </button>
          </div>
        ) : (
          <button className="nav-button" onClick={() => openAuth("login")}>
            Sign In <ArrowUpRight size={16} />
          </button>
        )}
      </nav>

      <main>

        {/* HERO */}

        <section className="hero" id="home">
          <div className="hero-content">
            <div className="eyebrow">
              <span className="live-dot" />
              A NEW WORLD OF CONNECTION
            </div>

            <h1>
              Meet beyond
              <span className="gradient-text"> names.</span>
              <br />
              Connect beyond
              <span className="gradient-text"> borders.</span>
            </h1>

            <p className="hero-description">
              Every stranger has a story. Every conversation
              holds a possibility. Step into NEXORA and discover
              the people you haven't met yet.
            </p>

            <div className="hero-actions">
              <button
                className="primary-button"
                onClick={() => currentUser
                  ? document.getElementById("discover")?.scrollIntoView({ behavior: "smooth" })
                  : openAuth("register")}
              >
                {currentUser ? "Start Discovering" : "Join NEXORA"}
                <ArrowRight size={18} />
              </button>

              <a href="#features" className="secondary-button">
                Explore NEXORA
              </a>
            </div>

            <div className="hero-note">
              <ShieldCheck size={16} />
              <span>18+ community · Respectful connections</span>
            </div>
          </div>

          <div className="hero-visual">
            <div className="orbit orbit-large" />
            <div className="orbit orbit-small" />

            <div className="floating-card card-top">
              <span className="mini-avatar avatar-one">A</span>
              <div>
                <strong>A new story</strong>
                <small>Waiting to be discovered</small>
              </div>
              <Sparkles size={18} className="card-sparkle" />
            </div>

            <div className="main-orb">
              <div className="orb-inner"><Orbit size={78} strokeWidth={1.1} /></div>
              <span className="orb-glow" />
            </div>

            <div className="floating-card card-bottom">
              <div className="online-indicator" />
              <div>
                <strong>Someone is out there.</strong>
                <small>Your next conversation awaits.</small>
              </div>
              <MessageCircle size={20} />
            </div>

            <span className="decor decor-one">✦</span>
            <span className="decor decor-two">✧</span>
            <span className="decor decor-three">✦</span>
          </div>
        </section>

        {/* USER PROFILE */}

        {currentUser && (
          <section className="nex-profile-card">
            <div className="nex-profile-avatar">
              {currentUser.username?.charAt(0).toUpperCase()}
            </div>

            <div className="nex-profile-info">
              <strong>Welcome to NEXORA, {currentUser.username}!</strong>
              <p>{currentUser.email}</p>
              <div className="nex-socket-label">
                {socketStatus === "connected"
                  ? <><Wifi size={13} color="#54d99a" /> Chat server connected</>
                  : <><WifiOff size={13} /> Connecting to chat server...</>}
              </div>
            </div>

            <CheckCircle2 color="#65dba0" size={24} />
          </section>
        )}

        {/* DISCOVER */}

        <section className="discover-section" id="discover">
          <div className="section-heading">
            <span className="section-label">YOUR NEXT CONNECTION</span>

            <h2>
              One click. <span className="gradient-text">A new story.</span>
            </h2>

            <p>Something interesting might be just one conversation away.</p>
          </div>

          <div className="discover-card">
            <div className="discover-icon"><Users size={34} /></div>

            <div className="discover-copy">
              <span className="available-label">
                <span className="live-dot" /> DISCOVERY AWAITS
              </span>

              <h3>
                {currentUser
                  ? "Ready for your next conversation?"
                  : "Ready to meet someone new?"}
              </h3>

              <p>Start exploring conversations with people around the world.</p>

              {currentUser && (
                <div className="nex-socket-label">
                  {socketStatus === "connected"
                    ? <><Wifi size={13} color="#54d99a" /> Ready to connect</>
                    : <><WifiOff size={13} /> Chat server connecting...</>}
                </div>
              )}
            </div>

            <button
              className="nex-discover-button"
              onClick={findStranger}
              disabled={currentUser && socketStatus !== "connected"}
            >
              {!currentUser ? "Create Account" :
                matchStatus === "searching" ? "Searching..." :
                matchStatus === "matched" ? "You're Connected" :
                "Find a Stranger"}
              {matchStatus === "searching"
                ? <Loader2 className="nex-spin" size={17} />
                : <ArrowRight size={17} />}
            </button>

            <div className="discover-decoration">N</div>
          </div>

          {/* MATCHING AND CHAT */}

          {currentUser && (
            <section className="nex-chat-wrap" id="live-chat">
              <div className="nex-chat-header">
                <div className="nex-chat-heading">
                  <div className="nex-chat-avatar">
                    {stranger
                      ? (stranger.username?.charAt(0).toUpperCase() || "?")
                      : <Orbit size={21} />}
                  </div>

                  <div>
                    <strong>
                      {stranger?.username || "NEXORA Stranger Chat"}
                    </strong>

                    <small>
                      {matchStatus === "matched"
                        ? <><span className="nex-chat-online" /> Connected with a stranger</>
                        : matchStatus === "searching"
                        ? "Searching for someone..."
                        : "Your next connection awaits"}
                    </small>
                  </div>
                </div>

                <div className="nex-chat-connection">
                  {socketStatus === "connected"
                    ? <><Wifi size={14} color="#54d99a" /> Online</>
                    : <><WifiOff size={14} /> Offline</>}
                </div>
              </div>

              <div className="nex-chat-body">
                {matchStatus !== "matched" ? (
                  <div className="nex-chat-empty">
                    <div className="nex-chat-empty-icon">
                      {matchStatus === "searching"
                        ? <Loader2 className="nex-spin" size={31} />
                        : <MessageSquare size={31} />}
                    </div>

                    <strong>
                      {matchStatus === "searching"
                        ? "Finding your connection..."
                        : "A conversation is waiting."}
                    </strong>

                    <p>
                      {matchStatus === "searching"
                        ? "We're looking for someone new. Stay here while we find a match."
                        : "Tap Find a Stranger to meet someone new and start a real-time conversation."}
                    </p>

                    {matchStatus === "idle" && (
                      <button
                        className="nex-discover-button"
                        onClick={findStranger}
                        disabled={socketStatus !== "connected"}
                      >
                        <Search size={17} /> Find Someone
                      </button>
                    )}

                    {matchStatus === "searching" && (
                      <button className="nex-chat-action" onClick={stopSearching}>
                        <X size={15} /> Stop Searching
                      </button>
                    )}
                  </div>
                ) : (
                  <>
                    {messages.map((message, index) => {
                      const isMine =
                        String(message.senderId) === String(currentUser._id || currentUser.id);

                      return (
                        <div
                          className={`nex-chat-message ${isMine ? "mine" : "theirs"}`}
                          key={message.id || index}
                        >
                          <div className="nex-chat-bubble">
                            {message.message}
                          </div>

                          <span className="nex-chat-time">
                            {message.timestamp
                              ? new Date(message.timestamp).toLocaleTimeString([], {
                                  hour: "2-digit",
                                  minute: "2-digit"
                                })
                              : ""}
                          </span>
                        </div>
                      );
                    })}

                    {strangerTyping && (
                      <div className="nex-typing">
                        Stranger is typing <span>•••</span>
                      </div>
                    )}

                    <div ref={messagesEndRef} />
                  </>
                )}
              </div>

              {chatNotice && (
                <div className="nex-chat-notice">{chatNotice}</div>
              )}

              {chatError && (
                <div className="nex-chat-error">
                  <AlertCircle size={14} style={{ verticalAlign: "middle", marginRight: 5 }} />
                  {chatError}
                </div>
              )}

              {matchStatus === "matched" && (
                <div className="nex-chat-input-area">
                  <form className="nex-chat-form" onSubmit={sendMessage}>
                    <input
                      type="text"
                      placeholder="Write your message..."
                      value={messageInput}
                      onChange={handleMessageInput}
                      maxLength={2000}
                      autoComplete="off"
                    />

                    <button
                      className="nex-chat-send"
                      type="submit"
                      disabled={!messageInput.trim() || socketStatus !== "connected"}
                      aria-label="Send message"
                    >
                      <Send size={17} />
                    </button>
                  </form>

                  <div className="nex-chat-actions">
                    <span className="nex-chat-hint">
                      Be kind. Respect each other's boundaries.
                    </span>

                    <div className="nex-chat-action-buttons">
                      <button className="nex-chat-action" onClick={stopSearching}>
                        <X size={14} /> End Chat
                      </button>

                      <button className="nex-chat-action primary" onClick={nextStranger}>
                        <SkipForward size={15} /> Next Stranger
                      </button>
                    </div>
                  </div>
                </div>
              )}
            </section>
          )}
        </section>

        {/* FEATURES */}

        <section className="features-section" id="features">
          <div className="section-heading">
            <span className="section-label">THE NEXORA EXPERIENCE</span>
            <h2>More than just <span className="gradient-text">a chat.</span></h2>
            <p>Everything begins with a connection.</p>
          </div>

          <div className="feature-grid">
            {features.map((feature) => {
              const Icon = feature.icon;

              return (
                <article className="feature-card" key={feature.title}>
                  <div className={`feature-icon ${feature.color}`}>
                    <Icon size={23} />
                  </div>

                  <h3>{feature.title}</h3>
                  <p>{feature.description}</p>

                  <span className="feature-arrow">
                    <ArrowUpRight size={19} />
                  </span>
                </article>
              );
            })}
          </div>
        </section>

        {/* SAFETY */}

        <section className="safety-section" id="safety">
          <div className="safety-icon"><Lock size={28} /></div>

          <div>
            <span className="section-label">CONNECTION WITH CONFIDENCE</span>

            <h2>
              Your privacy. <span className="gradient-text">Your boundaries.</span>
            </h2>

            <p>
              NEXORA is designed for adults aged 18 and above.
              Always respect other people and leave conversations
              whenever you choose.
            </p>
          </div>

          <ShieldCheck className="safety-decoration" size={90} />
        </section>

        {/* FINAL CTA */}

        <section className="final-cta" id="get-started">
          <span className="section-label">YOUR STORY STARTS HERE</span>

          <h2>
            Strangers today.
            <br />
            <span className="gradient-text">Connections tomorrow.</span>
          </h2>

          <p>Come curious. Leave connected.</p>

          <button
            className="primary-button"
            onClick={() => currentUser
              ? document.getElementById("discover")?.scrollIntoView({ behavior: "smooth" })
              : openAuth("register")}
          >
            {currentUser ? "Explore NEXORA" : "Create Your Account"}
            <ArrowRight size={18} />
          </button>
        </section>

        {/* BACKEND STATUS */}

        <section className="backend-panel" id="backend-status">
          <div className="backend-panel-header">
            <div>
              <span className="section-label">SYSTEM CONNECTION</span>
              <h3>NEXORA Backend</h3>
            </div>

            <button
              className="backend-refresh"
              onClick={checkBackend}
              disabled={backendStatus === "checking"}
              aria-label="Refresh backend status"
            >
              <RefreshCw
                size={17}
                className={backendStatus === "checking" ? "refresh-spin" : ""}
              />
            </button>
          </div>

          <div className="backend-status-row">
            <span className={`backend-status-dot ${backendStatus}`} />
            <strong>
              {backendStatus === "checking"
                ? "Checking connection..."
                : backendStatus === "online"
                ? "Backend Connected"
                : "Connection Unavailable"}
            </strong>
          </div>

          <p>
            {backendStatus === "online"
              ? "NEXORA server is responding successfully."
              : backendStatus === "checking"
              ? "Please wait while we check the server."
              : "Unable to reach the server. Try refreshing the connection."}
          </p>

          <div className="backend-status-row">
            <span className={`backend-status-dot ${
              databaseStatus === "connected" ? "online" : "offline"
            }`} />
            <strong>Database: {databaseStatus}</strong>
          </div>

          <div className="backend-status-row" style={{ marginTop: 10 }}>
            <span className={`backend-status-dot ${
              socketStatus === "connected" ? "online" : "offline"
            }`} />
            <strong>
              Chat Server: {socketStatus === "connected" ? "Connected" : "Disconnected"}
            </strong>
          </div>

          {lastChecked && (
            <small className="backend-last-checked">
              Last checked: {lastChecked}
            </small>
          )}
        </section>
      </main>

      {/* FOOTER */}

      <footer className="footer">
        <a href="#home" className="brand">
          <span className="brand-icon"><Orbit size={19} /></span>
          NEXORA<span className="brand-dot">.</span>
        </a>

        <span>Meet Beyond Names.</span>
        <span>© 2026 NEXORA</span>
      </footer>

      {renderAuthModal()}
    </div>
  );
}

export default App;
