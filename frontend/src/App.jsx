
import React, { useEffect, useState } from "react";
import {
  ArrowRight,
  ArrowUpRight,
  MessageCircle,
  Sparkles,
  ShieldCheck,
  Globe2,
  Lock,
  Users,
  Orbit,
  RefreshCw,
  X,
  Eye,
  EyeOff,
  Mail,
  User,
  Calendar,
  LogOut,
  CheckCircle2,
  AlertCircle,
  Loader2
} from "lucide-react";

import { API_BASE_URL } from "./config";
import { io } from "socket.io-client";

// =====================================
// FEATURES
// =====================================

const features = [
  {
    icon: Globe2,
    title: "Meet Beyond Borders",
    description:
      "Discover interesting people from different places, cultures and backgrounds.",
    color: "purple"
  },
  {
    icon: MessageCircle,
    title: "Conversations That Flow",
    description:
      "Enjoy smooth, instant messaging and meaningful conversations.",
    color: "blue"
  },
  {
    icon: Sparkles,
    title: "Find Your Connection",
    description:
      "Meet strangers who share your interests and curiosity.",
    color: "pink"
  },
  {
    icon: ShieldCheck,
    title: "Your Safety Matters",
    description:
      "Privacy controls, blocking and reporting are part of the experience.",
    color: "green"
  }
];

// =====================================
// MAIN APP
// =====================================

function App() {
  const [backendStatus, setBackendStatus] = useState("checking");
  const [databaseStatus, setDatabaseStatus] = useState("checking");
  const [lastChecked, setLastChecked] = useState("");
  const [onlineCount, setOnlineCount] = useState(0);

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

  // =====================================
  // LOAD EXISTING SESSION
  // =====================================

  useEffect(() => {
    checkBackend();
  }, []);

  useEffect(() => {
    const loadProfile = async () => {
      if (!token) {
        setCurrentUser(null);
        return;
      }

      try {
        const response = await fetch(
          `${API_BASE_URL}/api/auth/me`,
          {
            headers: {
              Authorization: `Bearer ${token}`
            }
          }
        );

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
  // AUTHENTICATED LIVE ONLINE CONNECTION
  // =====================================

  useEffect(() => {
    if (!token || !currentUser) {
      setOnlineCount(0);
      return undefined;
    }

    const socket = io(API_BASE_URL, {
      auth: { token },
      transports: ["websocket", "polling"],
      reconnection: true,
      reconnectionAttempts: Infinity,
      reconnectionDelay: 1000,
      reconnectionDelayMax: 10000,
      timeout: 20000
    });

    const handleOnlineCount = (payload) => {
      if (payload && payload.success && Number.isFinite(Number(payload.count))) {
        setOnlineCount(Math.max(0, Number(payload.count)));
      }
    };

    socket.on("connect", () => {
      socket.emit("online:request");
    });

    socket.on("online:count", handleOnlineCount);

    socket.on("connect_error", (error) => {
      console.warn("NEXORA live connection:", error.message);
    });

    return () => {
      socket.off("online:count", handleOnlineCount);
      socket.disconnect();
    };
  }, [token, currentUser]);

  // =====================================
  // FORM HANDLING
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

      const response = await fetch(
        `${API_BASE_URL}${endpoint}`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json"
          },
          body: JSON.stringify(payload)
        }
      );

      const data = await response.json();

      if (!response.ok || !data.success) {
        throw new Error(
          data.message || "Something went wrong."
        );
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
    localStorage.removeItem("nexora_token");

    setToken("");
    setCurrentUser(null);
    setAuthMode(null);
    setAuthMessage(null);
  };

  // =====================================
  // AUTH MODAL
  // IMPORTANT:
  // Render this function directly.
  // Do not use it as <AuthModal />.
  // This preserves input focus while typing.
  // =====================================

  const renderAuthModal = () => {
    if (!authMode) return null;

    const isRegister = authMode === "register";

    return (
      <div
        className="nex-auth-overlay"
        onMouseDown={(event) => {
          if (event.target === event.currentTarget) {
            closeAuth();
          }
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

            <span>
              NEXORA<span className="brand-dot">.</span>
            </span>
          </div>

          <div className="nex-auth-heading">
            <span className="section-label">
              {isRegister
                ? "YOUR JOURNEY BEGINS"
                : "WELCOME BACK"}
            </span>

            <h2>
              {isRegister ? (
                <>
                  Create your
                  <span className="gradient-text"> account.</span>
                </>
              ) : (
                <>
                  Welcome
                  <span className="gradient-text"> back.</span>
                </>
              )}
            </h2>

            <p>
              {isRegister
                ? "Join a world of conversations and unexpected connections."
                : "Your next conversation is waiting for you."}
            </p>
          </div>

          <form
            className="nex-auth-form"
            onSubmit={handleAuthentication}
          >

            {isRegister && (
              <div className="nex-auth-field">
                <label htmlFor="nex-username">
                  Username
                </label>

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
                    title="3-20 characters. Letters, numbers and underscores only."
                    autoComplete="username"
                    autoCapitalize="none"
                    spellCheck={false}
                    required
                  />
                </div>

                <small>
                  3-20 characters · Letters, numbers and _
                </small>
              </div>
            )}

            <div className="nex-auth-field">
              <label htmlFor="nex-email">
                Email Address
              </label>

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
                <label htmlFor="nex-dob">
                  Date of Birth
                </label>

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
              <label htmlFor="nex-password">
                Password
              </label>

              <div className="nex-auth-input-wrap">
                <Lock size={18} />

                <input
                  id="nex-password"
                  name="password"
                  type={showPassword ? "text" : "password"}
                  placeholder={
                    isRegister
                      ? "Create a strong password"
                      : "Enter your password"
                  }
                  value={formData.password}
                  onChange={handleInputChange}
                  minLength={8}
                  maxLength={72}
                  autoComplete={
                    isRegister
                      ? "new-password"
                      : "current-password"
                  }
                  required
                />

                <button
                  type="button"
                  className="nex-password-toggle"
                  onClick={() =>
                    setShowPassword((previous) => !previous)
                  }
                  aria-label="Toggle password visibility"
                >
                  {showPassword ? (
                    <EyeOff size={18} />
                  ) : (
                    <Eye size={18} />
                  )}
                </button>
              </div>

              {isRegister && (
                <small>
                  Use at least 8 characters.
                </small>
              )}
            </div>

            {authMessage && (
              <div
                className={`nex-auth-message ${authMessage.type}`}
                role="alert"
              >
                {authMessage.type === "success" ? (
                  <CheckCircle2 size={18} />
                ) : (
                  <AlertCircle size={18} />
                )}

                <span>{authMessage.text}</span>
              </div>
            )}

            <button
              type="submit"
              className="nex-auth-submit"
              disabled={loading}
            >
              {loading ? (
                <>
                  <Loader2 className="nex-spin" size={19} />
                  Please wait...
                </>
              ) : (
                <>
                  {isRegister
                    ? "Create My Account"
                    : "Sign In"}
                  <ArrowRight size={18} />
                </>
              )}
            </button>

          </form>

          <div className="nex-auth-switch">
            {isRegister ? (
              <>
                Already have an account?

                <button
                  type="button"
                  onClick={() => openAuth("login")}
                  disabled={loading}
                >
                  Sign in
                </button>
              </>
            ) : (
              <>
                New to NEXORA?

                <button
                  type="button"
                  onClick={() => openAuth("register")}
                  disabled={loading}
                >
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
          position: fixed;
          inset: 0;
          z-index: 9999;
          display: flex;
          align-items: center;
          justify-content: center;
          padding: 18px;
          overflow-y: auto;
          background: rgba(5, 5, 18, .78);
          backdrop-filter: blur(16px);
          animation: nexFadeIn .25s ease;
        }

        .nex-auth-modal {
          position: relative;
          width: 100%;
          max-width: 465px;
          max-height: calc(100dvh - 36px);
          overflow-y: auto;
          padding: 32px;
          border: 1px solid rgba(255,255,255,.12);
          border-radius: 25px;
          background: linear-gradient(145deg, #17152c, #0d1020);
          box-shadow: 0 30px 100px rgba(0,0,0,.55);
          color: #fff;
          animation: nexModalIn .35s ease;
          overscroll-behavior: contain;
        }

        .nex-auth-close {
          position: absolute;
          top: 18px;
          right: 18px;
          width: 37px;
          height: 37px;
          border: 1px solid rgba(255,255,255,.12);
          border-radius: 12px;
          background: rgba(255,255,255,.06);
          color: #fff;
          display: grid;
          place-items: center;
          cursor: pointer;
        }

        .nex-auth-brand {
          display: flex;
          align-items: center;
          gap: 11px;
          font-size: 21px;
          font-weight: 800;
          letter-spacing: 1.5px;
          margin-bottom: 32px;
        }

        .nex-auth-logo {
          width: 43px;
          height: 43px;
          display: grid;
          place-items: center;
          border-radius: 14px;
          color: #c5a5ff;
          background: linear-gradient(135deg, #5433a4, #222c68);
          box-shadow: 0 0 25px rgba(147,93,255,.22);
        }

        .nex-auth-heading {
          margin-bottom: 25px;
        }

        .nex-auth-heading h2 {
          font-size: clamp(27px, 6vw, 34px);
          line-height: 1.2;
          margin: 10px 0;
          letter-spacing: -1px;
        }

        .nex-auth-heading p {
          color: #a8a8c0;
          font-size: 14px;
          line-height: 1.7;
          margin: 0;
        }

        .nex-auth-form {
          display: flex;
          flex-direction: column;
          gap: 17px;
        }

        .nex-auth-field {
          display: flex;
          flex-direction: column;
          gap: 8px;
        }

        .nex-auth-field label {
          font-size: 13px;
          font-weight: 650;
          color: #e4e2f2;
        }

        .nex-auth-input-wrap {
          min-height: 51px;
          display: flex;
          align-items: center;
          gap: 11px;
          padding: 0 14px;
          border: 1px solid rgba(255,255,255,.12);
          border-radius: 13px;
          background: rgba(255,255,255,.045);
          color: #9c8bd1;
          transition: border .2s, background .2s, box-shadow .2s;
        }

        .nex-auth-input-wrap:focus-within {
          border-color: #9270ed;
          background: rgba(139,92,246,.08);
          box-shadow: 0 0 0 3px rgba(139,92,246,.10);
        }

        .nex-auth-input-wrap input {
          width: 100%;
          min-width: 0;
          border: none;
          outline: none;
          background: transparent;
          color: #fff;
          font-size: 14px;
          font-family: inherit;
          -webkit-appearance: none;
          appearance: none;
        }

        .nex-auth-input-wrap input::placeholder {
          color: #77758e;
        }

        .nex-auth-input-wrap input[type="date"] {
          color-scheme: dark;
        }

        .nex-auth-input-wrap input::-webkit-calendar-picker-indicator {
          cursor: pointer;
          opacity: .7;
        }

        .nex-auth-field small {
          color: #8988a3;
          font-size: 11px;
          line-height: 1.5;
        }

        .nex-auth-age-note {
          display: flex;
          align-items: center;
          gap: 5px;
          color: #b8a5f8 !important;
        }

        .nex-password-toggle {
          display: grid;
          place-items: center;
          flex-shrink: 0;
          padding: 5px;
          border: none;
          background: transparent;
          color: #a8a4c0;
          cursor: pointer;
        }

        .nex-auth-submit {
          min-height: 53px;
          display: flex;
          align-items: center;
          justify-content: center;
          gap: 11px;
          margin-top: 5px;
          border: none;
          border-radius: 14px;
          background: linear-gradient(100deg, #7651d6, #a35de8);
          color: white;
          font-size: 14px;
          font-weight: 750;
          cursor: pointer;
          box-shadow: 0 8px 25px rgba(127,79,218,.25);
          transition: transform .2s, filter .2s;
        }

        .nex-auth-submit:hover:not(:disabled) {
          transform: translateY(-2px);
          filter: brightness(1.12);
        }

        .nex-auth-submit:disabled {
          opacity: .65;
          cursor: not-allowed;
        }

        .nex-auth-message {
          display: flex;
          align-items: flex-start;
          gap: 9px;
          padding: 12px;
          border-radius: 11px;
          font-size: 12px;
          line-height: 1.5;
        }

        .nex-auth-message.success {
          color: #8de4b3;
          background: rgba(34,197,94,.10);
          border: 1px solid rgba(34,197,94,.2);
        }

        .nex-auth-message.error {
          color: #ff9baf;
          background: rgba(239,68,68,.10);
          border: 1px solid rgba(239,68,68,.2);
        }

        .nex-auth-switch {
          display: flex;
          align-items: center;
          justify-content: center;
          flex-wrap: wrap;
          gap: 6px;
          margin-top: 24px;
          color: #a5a3bb;
          font-size: 12px;
        }

        .nex-auth-switch button {
          padding: 3px;
          border: none;
          background: transparent;
          color: #c2a0ff;
          font-size: 12px;
          font-weight: 750;
          cursor: pointer;
        }

        .nex-auth-security {
          display: flex;
          align-items: center;
          justify-content: center;
          gap: 7px;
          margin-top: 23px;
          padding-top: 18px;
          border-top: 1px solid rgba(255,255,255,.08);
          color: #8887a3;
          font-size: 11px;
        }

        .nex-spin {
          animation: nexSpin 1s linear infinite;
        }

        @keyframes nexFadeIn {
          from { opacity: 0; }
          to { opacity: 1; }
        }

        @keyframes nexModalIn {
          from {
            opacity: 0;
            transform: translateY(18px) scale(.97);
          }
          to {
            opacity: 1;
            transform: translateY(0) scale(1);
          }
        }

        @keyframes nexSpin {
          to { transform: rotate(360deg); }
        }

        .nex-user-menu {
          display: flex;
          align-items: center;
          gap: 10px;
        }

        .nex-user-name {
          max-width: 115px;
          overflow: hidden;
          text-overflow: ellipsis;
          white-space: nowrap;
          color: #e5dafa;
          font-size: 13px;
          font-weight: 700;
        }

        .nex-user-avatar {
          width: 34px;
          height: 34px;
          display: grid;
          place-items: center;
          border-radius: 50%;
          background: linear-gradient(135deg,#7651d6,#b36bea);
          color: white;
          font-weight: 800;
        }

        .nex-logout {
          display: flex;
          align-items: center;
          gap: 6px;
          padding: 9px 12px;
          border: 1px solid rgba(255,255,255,.13);
          border-radius: 10px;
          background: rgba(255,255,255,.05);
          color: #d6cce9;
          font-size: 12px;
          cursor: pointer;
        }

        .nex-profile-card {
          display: flex;
          align-items: center;
          gap: 16px;
          max-width: 600px;
          margin: 25px auto;
          padding: 20px;
          border: 1px solid rgba(255,255,255,.12);
          border-radius: 17px;
          background: rgba(255,255,255,.045);
        }

        .nex-profile-avatar {
          width: 55px;
          height: 55px;
          flex-shrink: 0;
          display: grid;
          place-items: center;
          border-radius: 50%;
          background: linear-gradient(135deg,#7651d6,#b36bea);
          color: white;
          font-size: 23px;
          font-weight: 800;
        }

        .nex-profile-info {
          min-width: 0;
          flex: 1;
        }

        .nex-profile-info strong {
          color: white;
          font-size: 16px;
        }

        .nex-profile-info p {
          margin: 5px 0 0;
          color: #aaa5c0;
          font-size: 12px;
          overflow-wrap: anywhere;
        }

        .nex-nav-online {
          display: inline-flex;
          align-items: center;
          justify-content: center;
          gap: 7px;
          flex-shrink: 0;
          margin: 0 12px;
          padding: 8px 11px;
          border: 1px solid rgba(104, 231, 166, .2);
          border-radius: 999px;
          background: rgba(34, 197, 94, .07);
          color: #d9fbe8;
          white-space: nowrap;
          font-size: 12px;
          font-weight: 700;
        }

        .nex-nav-online-dot {
          width: 7px;
          height: 7px;
          flex: 0 0 7px;
          border-radius: 50%;
          background: #63e6a2;
          box-shadow: 0 0 10px rgba(99, 230, 162, .8);
          animation: nexOnlinePulse 1.8s ease-in-out infinite;
        }

        .nex-nav-online-count {
          color: #ffffff;
          font-variant-numeric: tabular-nums;
        }

        .nex-nav-online-label {
          color: #a9b7ae;
          font-size: 10px;
          letter-spacing: .7px;
        }

        @keyframes nexOnlinePulse {
          0%, 100% { opacity: 1; transform: scale(1); }
          50% { opacity: .55; transform: scale(.82); }
        }

        @media(max-width: 520px) {
          .nex-nav-online {
            gap: 5px;
            margin: 0 7px 0 auto;
            padding: 7px 8px;
            font-size: 11px;
          }

          .nex-nav-online-label {
            font-size: 9px;
          }

          .nex-auth-modal {
            padding: 25px 20px;
            border-radius: 20px;
          }

          .nex-auth-brand {
            margin-bottom: 25px;
          }

          .nex-user-name {
            display: none;
          }

          .nex-profile-card {
            margin: 20px 12px;
            padding: 15px;
          }

          .nex-logout {
            padding: 8px;
          }
        }
      `}</style>

      <div className="ambient ambient-one" />
      <div className="ambient ambient-two" />

      {/* NAVIGATION */}

      <nav className="navbar">
        <a href="#home" className="brand">
          <span className="brand-icon">
            <Orbit size={23} />
          </span>

          <span>
            NEXORA<span className="brand-dot">.</span>
          </span>
        </a>

        <div className="nav-links">
          <a href="#home">Home</a>
          <a href="#discover">Discover</a>
          <a href="#features">Features</a>
          <a href="#safety">Safety</a>
        </div>

        {currentUser && (
          <div
            className="nex-nav-online"
            title="Currently connected NEXORA members"
            aria-live="polite"
          >
            <span className="nex-nav-online-dot" />
            <span className="nex-nav-online-count">
              {onlineCount.toLocaleString()}
            </span>
            <span className="nex-nav-online-label">ONLINE</span>
          </div>
        )}

        {currentUser ? (
          <div className="nex-user-menu">
            <span className="nex-user-avatar">
              {currentUser.username?.charAt(0).toUpperCase()}
            </span>

            <span className="nex-user-name">
              {currentUser.username}
            </span>

            <button
              className="nex-logout"
              onClick={handleLogout}
            >
              <LogOut size={15} />
              Logout
            </button>
          </div>
        ) : (
          <button
            className="nav-button"
            onClick={() => openAuth("login")}
          >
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
                onClick={() =>
                  openAuth(currentUser ? "login" : "register")
                }
              >
                {currentUser
                  ? "Start Discovering"
                  : "Join NEXORA"}
                <ArrowRight size={18} />
              </button>

              <a href="#features" className="secondary-button">
                Explore NEXORA
              </a>
            </div>

            <div className="hero-note">
              <ShieldCheck size={16} />
              <span>
                18+ community · Respectful connections
              </span>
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
              <div className="orb-inner">
                <Orbit size={78} strokeWidth={1.1} />
              </div>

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

        {/* AUTHENTICATED USER PROFILE */}

        {currentUser && (
          <section className="nex-profile-card">
            <div className="nex-profile-avatar">
              {currentUser.username?.charAt(0).toUpperCase()}
            </div>

            <div className="nex-profile-info">
              <strong>
                Welcome to NEXORA, {currentUser.username}!
              </strong>

              <p>{currentUser.email}</p>
            </div>

            <CheckCircle2 color="#65dba0" size={24} />
          </section>
        )}

        {/* DISCOVER */}

        <section className="discover-section" id="discover">
          <div className="section-heading">
            <span className="section-label">
              YOUR NEXT CONNECTION
            </span>

            <h2>
              One click.{" "}
              <span className="gradient-text">A new story.</span>
            </h2>

            <p>
              Something interesting might be just one conversation away.
            </p>
          </div>

          <div className="discover-card">
            <div className="discover-icon">
              <Users size={34} />
            </div>

            <div className="discover-copy">
              <span className="available-label">
                <span className="live-dot" /> DISCOVERY AWAITS
              </span>

              <h3>
                {currentUser
                  ? "Ready for your first conversation?"
                  : "Ready to meet someone new?"}
              </h3>

              <p>
                Start exploring conversations with people around the world.
              </p>
            </div>

            <button
              className="discover-button"
              onClick={() =>
                openAuth(currentUser ? "login" : "register")
              }
            >
              {currentUser ? "Coming Soon" : "Create Account"}
              <ArrowRight size={17} />
            </button>

            <div className="discover-decoration">N</div>
          </div>
        </section>

        {/* FEATURES */}

        <section className="features-section" id="features">
          <div className="section-heading">
            <span className="section-label">
              THE NEXORA EXPERIENCE
            </span>

            <h2>
              More than just{" "}
              <span className="gradient-text">a chat.</span>
            </h2>

            <p>Everything begins with a connection.</p>
          </div>

          <div className="feature-grid">
            {features.map((feature) => {
              const Icon = feature.icon;

              return (
                <article
                  className="feature-card"
                  key={feature.title}
                >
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
          <div className="safety-icon">
            <Lock size={28} />
          </div>

          <div>
            <span className="section-label">
              CONNECTION WITH CONFIDENCE
            </span>

            <h2>
              Your privacy.{" "}
              <span className="gradient-text">Your boundaries.</span>
            </h2>

            <p>
              NEXORA is designed for adults aged 18 and above.
              Block, report and leave conversations whenever you choose.
            </p>
          </div>

          <ShieldCheck
            className="safety-decoration"
            size={90}
          />
        </section>

        {/* FINAL CTA */}

        <section className="final-cta" id="get-started">
          <span className="section-label">
            YOUR STORY STARTS HERE
          </span>

          <h2>
            Strangers today.
            <br />
            <span className="gradient-text">
              Connections tomorrow.
            </span>
          </h2>

          <p>Come curious. Leave connected.</p>

          <button
            className="primary-button"
            onClick={() =>
              openAuth(currentUser ? "login" : "register")
            }
          >
            {currentUser
              ? "Explore NEXORA"
              : "Create Your Account"}
            <ArrowRight size={18} />
          </button>
        </section>

        {/* BACKEND STATUS */}

        <section className="backend-panel" id="backend-status">
          <div className="backend-panel-header">
            <div>
              <span className="section-label">
                SYSTEM CONNECTION
              </span>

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
                className={
                  backendStatus === "checking"
                    ? "refresh-spin"
                    : ""
                }
              />
            </button>
          </div>

          <div className="backend-status-row">
            <span
              className={`backend-status-dot ${backendStatus}`}
            />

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
            <span
              className={`backend-status-dot ${
                databaseStatus === "connected"
                  ? "online"
                  : "offline"
              }`}
            />

            <strong>
              Database: {databaseStatus}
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
          <span className="brand-icon">
            <Orbit size={19} />
          </span>

          NEXORA<span className="brand-dot">.</span>
        </a>

        <span>Meet Beyond Names.</span>
        <span>© 2026 NEXORA</span>
      </footer>

      {/* AUTH MODAL */}

      {renderAuthModal()}

    </div>
  );
}

export default App;
