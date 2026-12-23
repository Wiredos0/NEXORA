
import React, { useEffect, useRef, useState, useCallback } from "react";
import {
  ArrowRight, ArrowUpRight, MessageCircle, Sparkles,
  ShieldCheck, Globe2, Lock, Users, Orbit, RefreshCw,
  X, Eye, EyeOff, Mail, User, Calendar, LogOut,
  CheckCircle2, AlertCircle, Loader2, Send, SkipForward,
  Search, Wifi, WifiOff, Smile, MessageSquare, UserCircle,
  Settings, UserPlus, UserCheck, UserX, Ban, Flag,
  Shield, Crown, Code2, LayoutDashboard, ChevronDown,
  ChevronUp, Edit3, Save, Trash2, Heart, ZoomIn, ZoomOut,
  Clock, MoreHorizontal, ArrowLeft, Check, CircleUserRound
} from "lucide-react";

import { io } from "socket.io-client";
import { API_BASE_URL } from "./config";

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

const getId = (user) => String(user?._id || user?.id || "");

const getInitial = (name) =>
  String(name || "?").charAt(0).toUpperCase();

const formatTime = (value) => {
  if (!value) return "";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  return date.toLocaleTimeString([], {
    hour: "2-digit",
    minute: "2-digit"
  });
};

function App() {
  // =====================================
  // AUTHENTICATION
  // =====================================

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
  // CHAT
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
  const [chatZoom, setChatZoom] = useState(13);

  // =====================================
  // NEW FEATURES STATE
  // =====================================

  const [onlineCount, setOnlineCount] = useState(0);

  const [profileEditing, setProfileEditing] = useState(false);
  const [profileForm, setProfileForm] = useState({
    username: "",
    bio: "",
    avatar: ""
  });

  const [friends, setFriends] = useState([]);
  const [incomingRequests, setIncomingRequests] = useState([]);
  const [outgoingRequests, setOutgoingRequests] = useState([]);

  const [publicProfile, setPublicProfile] = useState(null);
  const [showPublicProfile, setShowPublicProfile] = useState(false);

  const [dashboardOpen, setDashboardOpen] = useState(false);
  const [adminOverview, setAdminOverview] = useState(null);
  const [adminUsers, setAdminUsers] = useState([]);
  const [adminReports, setAdminReports] = useState([]);

  const [activeTab, setActiveTab] = useState("overview");
  const [dashboardLoading, setDashboardLoading] = useState(false);

  const [reportOpen, setReportOpen] = useState(false);
  const [reportReason, setReportReason] = useState("harassment");
  const [reportDetails, setReportDetails] = useState("");

  const [actionLoading, setActionLoading] = useState(false);
  const [appNotice, setAppNotice] = useState("");

  const isStaff = ["owner", "admin", "developer"].includes(
    currentUser?.role
  );

  const isOwner = currentUser?.role === "owner";

  // =====================================
  // API HELPER
  // =====================================

  const apiRequest = useCallback(async (endpoint, options = {}) => {
    const headers = {
      ...(options.body ? { "Content-Type": "application/json" } : {}),
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...options.headers
    };

    const response = await fetch(`${API_BASE_URL}${endpoint}`, {
      ...options,
      headers
    });

    let data = {};

    try {
      data = await response.json();
    } catch {
      throw new Error("Invalid server response.");
    }

    if (!response.ok || data.success === false) {
      throw new Error(data.message || "Request failed.");
    }

    return data;
  }, [token]);

  const showNotice = (message) => {
    setAppNotice(message);
    window.setTimeout(() => setAppNotice(""), 3500);
  };

  // =====================================
  // BACKEND STATUS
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
      console.error("NEXORA Backend:", error);
      setBackendStatus("offline");
      setDatabaseStatus("offline");
    }

    setLastChecked(new Date().toLocaleTimeString());
  };

  useEffect(() => {
    checkBackend();
  }, []);

  // =====================================
  // LOAD USER SESSION
  // =====================================

  useEffect(() => {
    let cancelled = false;

    const loadProfile = async () => {
      if (!token) {
        setCurrentUser(null);
        return;
      }

      try {
        const response = await fetch(`${API_BASE_URL}/api/auth/me`, {
          headers: { Authorization: `Bearer ${token}` }
        });

        const data = await response.json();

        if (!response.ok || !data.success) {
          throw new Error("Session expired");
        }

        if (!cancelled) setCurrentUser(data.user);
      } catch {
        localStorage.removeItem("nexora_token");
        if (!cancelled) {
          setToken("");
          setCurrentUser(null);
        }
      }
    };

    loadProfile();

    return () => {
      cancelled = true;
    };
  }, [token]);

  // =====================================
  // PROFILE FORM SYNC
  // =====================================

  useEffect(() => {
    if (!currentUser) return;

    setProfileForm({
      username: currentUser.username || "",
      bio: currentUser.bio || "",
      avatar: currentUser.avatar || ""
    });
  }, [currentUser]);

  // =====================================
  // ONLINE COUNTER
  // =====================================

  useEffect(() => {
    let active = true;

    const loadOnlineCount = async () => {
      try {
        const response = await fetch(`${API_BASE_URL}/api/online-count`);
        const data = await response.json();

        if (active && response.ok) {
          setOnlineCount(Number(data.count ?? data.onlineCount ?? 0));
        }
      } catch (error) {
        console.error("Online count:", error);
      }
    };

    loadOnlineCount();

    return () => {
      active = false;
    };
  }, []);

  // =====================================
  // SOCKET CONNECTION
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
      socket.emit("online:request");
    });

    socket.on("connect_error", (error) => {
      console.error("Socket:", error.message);
      setSocketStatus("disconnected");
      setChatError("Unable to connect to chat. Please try again.");
    });

    socket.on("disconnect", () => {
      setSocketStatus("disconnected");
      setStrangerTyping(false);
    });

    socket.on("online:count", (data) => {
      setOnlineCount(Number(data?.count ?? data?.onlineCount ?? 0));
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

      window.setTimeout(() => {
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
  // AUTO SCROLL
  // =====================================

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({
      behavior: "smooth",
      block: "end"
    });
  }, [messages, strangerTyping]);

  // =====================================
  // LOAD FRIENDS
  // =====================================

  const loadFriends = useCallback(async () => {
    if (!token) return;

    try {
      const data = await apiRequest("/api/friends");
      setFriends(Array.isArray(data.friends) ? data.friends : []);
    } catch (error) {
      console.error("Friends:", error.message);
    }
  }, [token, apiRequest]);

  const loadFriendRequests = useCallback(async () => {
    if (!token) return;

    try {
      const [incoming, outgoing] = await Promise.all([
        apiRequest("/api/friends/requests?type=incoming"),
        apiRequest("/api/friends/requests?type=outgoing")
      ]);

      setIncomingRequests(
        Array.isArray(incoming.requests) ? incoming.requests : []
      );

      setOutgoingRequests(
        Array.isArray(outgoing.requests) ? outgoing.requests : []
      );
    } catch (error) {
      console.error("Friend requests:", error.message);
    }
  }, [token, apiRequest]);

  useEffect(() => {
    if (!currentUser) {
      setFriends([]);
      setIncomingRequests([]);
      setOutgoingRequests([]);
      return;
    }

    loadFriends();
    loadFriendRequests();
  }, [currentUser, loadFriends, loadFriendRequests]);

  // =====================================
  // PROFILE UPDATE
  // =====================================

  const saveProfile = async (event) => {
    event.preventDefault();

    if (actionLoading) return;

    setActionLoading(true);

    try {
      const data = await apiRequest("/api/auth/me", {
        method: "PATCH",
        body: JSON.stringify({
          username: profileForm.username.trim(),
          bio: profileForm.bio.trim(),
          avatar: profileForm.avatar.trim()
        })
      });

      if (data.user) setCurrentUser(data.user);

      setProfileEditing(false);
      showNotice("Your profile has been updated!");
    } catch (error) {
      showNotice(error.message);
    } finally {
      setActionLoading(false);
    }
  };

  // =====================================
  // PUBLIC PROFILE
  // =====================================

  const openPublicProfile = async (userId) => {
    if (!userId) return;

    try {
      const data = await apiRequest(`/api/users/${userId}`);
      setPublicProfile(data.user || data);
      setShowPublicProfile(true);
    } catch (error) {
      showNotice(error.message);
    }
  };

  // =====================================
  // FRIEND REQUESTS
  // =====================================

  const sendFriendRequest = async (userId) => {
    if (!userId || actionLoading) return;

    setActionLoading(true);

    try {
      await apiRequest("/api/friends/requests", {
        method: "POST",
        body: JSON.stringify({ receiverId: userId })
      });

      showNotice("Friend request sent!");
      await loadFriendRequests();
    } catch (error) {
      showNotice(error.message);
    } finally {
      setActionLoading(false);
    }
  };

  const respondFriendRequest = async (requestId, action) => {
    if (!requestId || actionLoading) return;

    setActionLoading(true);

    try {
      await apiRequest(`/api/friends/requests/${requestId}`, {
        method: "PATCH",
        body: JSON.stringify({ action })
      });

      showNotice(
        action === "accept"
          ? "Friend request accepted!"
          : "Friend request declined."
      );

      await Promise.all([loadFriends(), loadFriendRequests()]);
    } catch (error) {
      showNotice(error.message);
    } finally {
      setActionLoading(false);
    }
  };

  const removeFriend = async (userId) => {
    if (!window.confirm("Remove this friend?")) return;

    try {
      await apiRequest(`/api/friends/${userId}`, {
        method: "DELETE"
      });

      await loadFriends();
      showNotice("Friend removed.");
    } catch (error) {
      showNotice(error.message);
    }
  };

  // =====================================
  // BLOCK USER
  // =====================================

  const blockUser = async (userId) => {
    if (!userId) return;

    if (!window.confirm("Are you sure you want to block this user?")) {
      return;
    }

    try {
      await apiRequest(`/api/users/${userId}/block`, {
        method: "POST"
      });

      setShowPublicProfile(false);
      setPublicProfile(null);

      if (stranger && getId(stranger) === String(userId)) {
        socketRef.current?.emit("stranger:next");
        setStranger(null);
        setMessages([]);
        setMatchStatus("searching");
      }

      showNotice("User blocked successfully.");
      await loadFriends();
      await loadFriendRequests();
    } catch (error) {
      showNotice(error.message);
    }
  };

  // =====================================
  // REPORT USER
  // =====================================

  const submitReport = async (event) => {
    event.preventDefault();

    if (!stranger || actionLoading) return;

    setActionLoading(true);

    try {
      await apiRequest("/api/reports", {
        method: "POST",
        body: JSON.stringify({
          reportedUserId: getId(stranger),
          reason: reportReason,
          details: reportDetails.trim()
        })
      });

      setReportOpen(false);
      setReportDetails("");
      showNotice("Report submitted. Thank you for helping keep NEXORA safe.");
    } catch (error) {
      showNotice(error.message);
    } finally {
      setActionLoading(false);
    }
  };

  // =====================================
  // ADMIN DASHBOARD
  // =====================================

  const loadAdminDashboard = async () => {
    if (!isStaff) return;

    setDashboardLoading(true);

    try {
      const [overview, users, reports] = await Promise.all([
        apiRequest("/api/admin/overview"),
        apiRequest("/api/admin/users"),
        apiRequest("/api/admin/reports")
      ]);

      setAdminOverview(overview);
      setAdminUsers(Array.isArray(users.users) ? users.users : []);
      setAdminReports(Array.isArray(reports.reports) ? reports.reports : []);
    } catch (error) {
      showNotice(error.message);
    } finally {
      setDashboardLoading(false);
    }
  };

  useEffect(() => {
    if (dashboardOpen && isStaff) {
      loadAdminDashboard();
    }
  }, [dashboardOpen, currentUser]);

  const updateAdminUser = async (userId, changes) => {
    if (!userId) return;

    try {
      await apiRequest(`/api/admin/users/${userId}`, {
        method: "PATCH",
        body: JSON.stringify(changes)
      });

      showNotice("User updated successfully.");
      await loadAdminDashboard();
    } catch (error) {
      showNotice(error.message);
    }
  };

  const updateAdminReport = async (reportId, status) => {
    try {
      await apiRequest(`/api/admin/reports/${reportId}`, {
        method: "PATCH",
        body: JSON.stringify({ status })
      });

      showNotice("Report updated.");
      await loadAdminDashboard();
    } catch (error) {
      showNotice(error.message);
    }
  };

  // =====================================
  // MATCHING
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
    setMessages([]);
    setStrangerTyping(false);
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

  const endChat = () => {
    const socket = socketRef.current;

    if (!socket || !socket.connected) return;

    // The current backend uses stranger:next to end the active
    // match and enter the matching queue. Stop that queue afterward.
    socket.emit("stranger:next");

    window.setTimeout(() => {
      socket.emit("stranger:stop");
    }, 350);

    setStranger(null);
    setMessages([]);
    setMessageInput("");
    setStrangerTyping(false);
    setMatchStatus("idle");
    setChatNotice("Conversation ended.");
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

    clearTimeout(typingTimeoutRef.current);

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

    typingTimeoutRef.current = window.setTimeout(() => {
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
        headers: { "Content-Type": "application/json" },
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

      window.setTimeout(() => {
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

    setDashboardOpen(false);
    setProfileEditing(false);
    setShowPublicProfile(false);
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
            <div className="nex-auth-logo"><Orbit size={29} /></div>
            <span>NEXORA<span className="brand-dot">.</span></span>
          </div>

          <div className="nex-auth-heading">
            <span className="section-label">
              {isRegister ? "YOUR JOURNEY BEGINS" : "WELCOME BACK"}
            </span>

            <h2>
              {isRegister
                ? <>Create your <span className="gradient-text">account.</span></>
                : <>Welcome <span className="gradient-text">back.</span></>}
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
                <><Loader2 className="nex-spin" size={19} /> Please wait...</>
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
  // PROFILE EDIT MODAL
  // =====================================

  const renderProfileEditor = () => {
    if (!profileEditing) return null;

    return (
      <div className="nex-modal-overlay" onMouseDown={(event) => {
        if (event.target === event.currentTarget) setProfileEditing(false);
      }}>
        <div className="nex-feature-modal">
          <button className="nex-modal-close" onClick={() => setProfileEditing(false)}>
            <X size={20} />
          </button>

          <div className="nex-modal-heading">
            <div className="nex-feature-icon"><Edit3 size={23} /></div>
            <span className="section-label">YOUR IDENTITY</span>
            <h2>Edit your <span className="gradient-text">profile.</span></h2>
            <p>Make your NEXORA profile feel like you.</p>
          </div>

          <form onSubmit={saveProfile} className="nex-feature-form">
            <label>Username</label>
            <input
              value={profileForm.username}
              onChange={(event) => setProfileForm({
                ...profileForm,
                username: event.target.value
              })}
              minLength={3}
              maxLength={20}
              pattern="[A-Za-z0-9_]{3,20}"
              required
            />

            <label>Bio</label>
            <textarea
              value={profileForm.bio}
              onChange={(event) => setProfileForm({
                ...profileForm,
                bio: event.target.value
              })}
              maxLength={250}
              rows={4}
              placeholder="Tell people a little about yourself..."
            />

            <label>Avatar Image URL</label>
            <input
              type="url"
              value={profileForm.avatar}
              onChange={(event) => setProfileForm({
                ...profileForm,
                avatar: event.target.value
              })}
              placeholder="https://example.com/avatar.jpg"
            />

            <small>{profileForm.bio.length}/250 characters</small>

            <button className="nex-feature-submit" disabled={actionLoading}>
              {actionLoading
                ? <Loader2 size={17} className="nex-spin" />
                : <Save size={17} />}
              Save Profile
            </button>
          </form>
        </div>
      </div>
    );
  };

  // =====================================
  // PUBLIC PROFILE MODAL
  // =====================================

  const renderPublicProfile = () => {
    if (!showPublicProfile || !publicProfile) return null;

    const isFriend = friends.some(
      (friend) => getId(friend) === getId(publicProfile)
    );

    const hasPendingRequest = outgoingRequests.some(
      (request) =>
        getId(request.receiver) === getId(publicProfile) ||
        getId(request.receiverId) === getId(publicProfile)
    );

    return (
      <div className="nex-modal-overlay" onMouseDown={(event) => {
        if (event.target === event.currentTarget) setShowPublicProfile(false);
      }}>
        <div className="nex-feature-modal nex-public-modal">
          <button className="nex-modal-close" onClick={() => setShowPublicProfile(false)}>
            <X size={20} />
          </button>

          <div className="nex-public-avatar">
            {publicProfile.avatar
              ? <img src={publicProfile.avatar} alt="Profile" />
              : getInitial(publicProfile.username)}
          </div>

          <h2>{publicProfile.username}</h2>

          <span className="nex-role-label">
            {publicProfile.role || "NEXORA Member"}
          </span>

          <p className="nex-public-bio">
            {publicProfile.bio || "This user hasn't written a bio yet."}
          </p>

          <div className="nex-public-status">
            <span className={`nex-presence-dot ${publicProfile.isOnline ? "online" : ""}`} />
            {publicProfile.isOnline ? "Online now" : "Currently offline"}
          </div>

          {getId(publicProfile) !== getId(currentUser) && (
            <div className="nex-public-actions">
              {!isFriend && (
                <button
                  className="nex-feature-submit"
                  disabled={actionLoading || hasPendingRequest}
                  onClick={() => sendFriendRequest(getId(publicProfile))}
                >
                  <UserPlus size={17} />
                  {hasPendingRequest ? "Request Sent" : "Add Friend"}
                </button>
              )}

              {isFriend && (
                <span className="nex-friend-badge">
                  <UserCheck size={16} /> Friends
                </span>
              )}

              <button
                className="nex-danger-button"
                onClick={() => blockUser(getId(publicProfile))}
              >
                <Ban size={16} /> Block User
              </button>
            </div>
          )}
        </div>
      </div>
    );
  };

  // =====================================
  // REPORT MODAL
  // =====================================

  const renderReportModal = () => {
    if (!reportOpen) return null;

    return (
      <div className="nex-modal-overlay" onMouseDown={(event) => {
        if (event.target === event.currentTarget) setReportOpen(false);
      }}>
        <div className="nex-feature-modal">
          <button className="nex-modal-close" onClick={() => setReportOpen(false)}>
            <X size={20} />
          </button>

          <div className="nex-modal-heading">
            <div className="nex-feature-icon danger"><Flag size={23} /></div>
            <span className="section-label">COMMUNITY SAFETY</span>
            <h2>Report a <span className="gradient-text">user.</span></h2>
            <p>Help us keep NEXORA respectful and safe.</p>
          </div>

          <form onSubmit={submitReport} className="nex-feature-form">
            <label>Reason</label>
            <select
              value={reportReason}
              onChange={(event) => setReportReason(event.target.value)}
            >
              <option value="harassment">Harassment or bullying</option>
              <option value="inappropriate">Inappropriate content</option>
              <option value="spam">Spam or advertising</option>
              <option value="fake_profile">Fake profile or impersonation</option>
              <option value="underage">Suspected underage user</option>
              <option value="other">Other</option>
            </select>

            <label>Additional details (optional)</label>
            <textarea
              value={reportDetails}
              onChange={(event) => setReportDetails(event.target.value)}
              rows={4}
              maxLength={1000}
              placeholder="Tell us what happened..."
            />

            <button className="nex-feature-submit" disabled={actionLoading}>
              {actionLoading ? <Loader2 size={17} className="nex-spin" /> : <Flag size={17} />}
              Submit Report
            </button>
          </form>
        </div>
      </div>
    );
  };

  // =====================================
  // DASHBOARD
  // =====================================

  const renderDashboard = () => {
    if (!dashboardOpen || !isStaff) return null;

    const overview = adminOverview?.overview || adminOverview || {};

    return (
      <div className="nex-dashboard-overlay">
        <div className="nex-dashboard">
          <div className="nex-dashboard-header">
            <div className="nex-dashboard-brand">
              <div className="nex-auth-logo"><LayoutDashboard size={23} /></div>
              <div>
                <strong>NEXORA Control Center</strong>
                <small>
                  {currentUser?.role?.toUpperCase()} DASHBOARD
                </small>
              </div>
            </div>

            <button className="nex-modal-close" onClick={() => setDashboardOpen(false)}>
              <X size={21} />
            </button>
          </div>

          <div className="nex-dashboard-tabs">
            {[
              ["overview", "Overview", LayoutDashboard],
              ["users", "Users", Users],
              ["reports", "Reports", Flag]
            ].map(([tab, label, Icon]) => (
              <button
                key={tab}
                className={activeTab === tab ? "active" : ""}
                onClick={() => setActiveTab(tab)}
              >
                <Icon size={16} /> {label}
              </button>
            ))}
          </div>

          {dashboardLoading ? (
            <div className="nex-dashboard-loading">
              <Loader2 size={30} className="nex-spin" />
              <p>Loading dashboard...</p>
            </div>
          ) : (
            <div className="nex-dashboard-content">
              {activeTab === "overview" && (
                <>
                  <h2>Welcome back, <span className="gradient-text">{currentUser.username}</span></h2>
                  <p className="nex-dashboard-subtitle">
                    Here's what's happening across NEXORA.
                  </p>

                  <div className="nex-stat-grid">
                    <div className="nex-stat-card">
                      <Users size={20} />
                      <strong>{overview.totalUsers ?? overview.users ?? "—"}</strong>
                      <span>Total Users</span>
                    </div>

                    <div className="nex-stat-card">
                      <Wifi size={20} />
                      <strong>{onlineCount}</strong>
                      <span>Online Now</span>
                    </div>

                    <div className="nex-stat-card">
                      <Flag size={20} />
                      <strong>{overview.pendingReports ?? overview.reports ?? "—"}</strong>
                      <span>Reports</span>
                    </div>
                  </div>

                  <button className="nex-dashboard-refresh" onClick={loadAdminDashboard}>
                    <RefreshCw size={16} /> Refresh Dashboard
                  </button>
                </>
              )}

              {activeTab === "users" && (
                <>
                  <h2>Community <span className="gradient-text">Members</span></h2>
                  <p className="nex-dashboard-subtitle">
                    Review and manage NEXORA accounts.
                  </p>

                  <div className="nex-admin-list">
                    {adminUsers.length === 0 && <p>No users found.</p>}

                    {adminUsers.map((user) => (
                      <div className="nex-admin-row" key={getId(user)}>
                        <div className="nex-admin-user">
                          <div className="nex-admin-avatar">
                            {getInitial(user.username)}
                          </div>
                          <div>
                            <strong>{user.username}</strong>
                            <small>{user.email}</small>
                            <small>{user.role} · {user.isBanned ? "Banned" : "Active"}</small>
                          </div>
                        </div>

                        <div className="nex-admin-actions">
                          {user.isBanned ? (
                            <button onClick={() => updateAdminUser(getId(user), { action: "unban" })}>
                              Unban
                            </button>
                          ) : (
                            <button
                              className="danger"
                              onClick={() => {
                                if (window.confirm(`Ban ${user.username}?`)) {
                                  updateAdminUser(getId(user), { action: "ban" });
                                }
                              }}
                            >
                              Ban
                            </button>
                          )}

                          {isOwner && getId(user) !== getId(currentUser) && (
                            <select
                              defaultValue={user.role}
                              onChange={(event) => {
                                if (window.confirm(`Change ${user.username}'s role?`)) {
                                  updateAdminUser(getId(user), {
                                    action: "role",
                                    role: event.target.value
                                  });
                                }
                              }}
                            >
                              <option value="user">User</option>
                              <option value="admin">Admin</option>
                              <option value="developer">Developer</option>
                              <option value="owner">Owner</option>
                            </select>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                </>
              )}

              {activeTab === "reports" && (
                <>
                  <h2>Safety <span className="gradient-text">Reports</span></h2>
                  <p className="nex-dashboard-subtitle">
                    Review reports submitted by the community.
                  </p>

                  <div className="nex-admin-list">
                    {adminReports.length === 0 && <p>No reports available.</p>}

                    {adminReports.map((report) => (
                      <div className="nex-report-card" key={getId(report) || report._id}>
                        <div>
                          <strong>{report.reason || "Community report"}</strong>
                          <p>{report.details || "No additional details."}</p>
                          <small>
                            Status: {report.status || "pending"}
                          </small>
                        </div>

                        <div className="nex-admin-actions">
                          <button onClick={() => updateAdminReport(getId(report), "reviewed")}>
                            Review
                          </button>
                          <button
                            className="danger"
                            onClick={() => updateAdminReport(getId(report), "dismissed")}
                          >
                            Dismiss
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                </>
              )}
            </div>
          )}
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
        .nex-auth-overlay,.nex-modal-overlay {
          position:fixed;inset:0;z-index:9999;display:flex;
          align-items:center;justify-content:center;padding:18px;
          overflow-y:auto;background:rgba(5,5,18,.82);
          backdrop-filter:blur(16px);animation:nexFadeIn .25s ease;
        }
        .nex-auth-modal,.nex-feature-modal {
          position:relative;width:100%;max-width:465px;
          max-height:calc(100dvh - 36px);overflow-y:auto;
          padding:30px;border:1px solid rgba(255,255,255,.12);
          border-radius:24px;background:linear-gradient(145deg,#17152c,#0d1020);
          box-shadow:0 30px 100px rgba(0,0,0,.55);color:#fff;
          animation:nexModalIn .3s ease;
        }
        .nex-auth-close,.nex-modal-close {
          position:absolute;top:16px;right:16px;width:37px;height:37px;
          border:1px solid rgba(255,255,255,.12);border-radius:11px;
          background:rgba(255,255,255,.06);color:#fff;
          display:grid;place-items:center;cursor:pointer;
        }
        .nex-auth-brand {display:flex;align-items:center;gap:11px;font-size:21px;font-weight:800;letter-spacing:1.5px;margin-bottom:28px}
        .nex-auth-logo {width:43px;height:43px;display:grid;place-items:center;border-radius:14px;color:#c5a5ff;background:linear-gradient(135deg,#5433a4,#222c68)}
        .nex-auth-heading {margin-bottom:24px}
        .nex-auth-heading h2,.nex-modal-heading h2 {font-size:clamp(27px,6vw,34px);line-height:1.2;margin:10px 0;letter-spacing:-1px}
        .nex-auth-heading p,.nex-modal-heading p {color:#a8a8c0;font-size:13px;line-height:1.7;margin:0}
        .nex-auth-form,.nex-feature-form {display:flex;flex-direction:column;gap:15px}
        .nex-auth-field {display:flex;flex-direction:column;gap:8px}
        .nex-auth-field label,.nex-feature-form label {font-size:13px;font-weight:650;color:#e4e2f2}
        .nex-auth-input-wrap {min-height:51px;display:flex;align-items:center;gap:11px;padding:0 14px;border:1px solid rgba(255,255,255,.12);border-radius:13px;background:rgba(255,255,255,.045);color:#9c8bd1;transition:.2s}
        .nex-auth-input-wrap:focus-within {border-color:#9270ed;background:rgba(139,92,246,.08);box-shadow:0 0 0 3px rgba(139,92,246,.10)}
        .nex-auth-input-wrap input {width:100%;min-width:0;border:none;outline:none;background:transparent;color:#fff;font-size:14px;font-family:inherit;appearance:none}
        .nex-auth-input-wrap input::placeholder {color:#77758e}
        .nex-auth-input-wrap input[type="date"] {color-scheme:dark}
        .nex-auth-field small,.nex-feature-form small {color:#8988a3;font-size:11px;line-height:1.5}
        .nex-auth-age-note {display:flex;align-items:center;gap:5px;color:#b8a5f8!important}
        .nex-password-toggle {display:grid;place-items:center;padding:5px;border:none;background:transparent;color:#a8a4c0;cursor:pointer}
        .nex-auth-submit,.nex-feature-submit {min-height:49px;display:flex;align-items:center;justify-content:center;gap:10px;margin-top:5px;border:0;border-radius:13px;background:linear-gradient(100deg,#7651d6,#a35de8);color:white;font-size:13px;font-weight:750;cursor:pointer}
        .nex-auth-submit:disabled,.nex-feature-submit:disabled {opacity:.6;cursor:not-allowed}
        .nex-auth-message {display:flex;align-items:flex-start;gap:9px;padding:12px;border-radius:11px;font-size:12px;line-height:1.5}
        .nex-auth-message.success {color:#8de4b3;background:rgba(34,197,94,.10);border:1px solid rgba(34,197,94,.2)}
        .nex-auth-message.error {color:#ff9baf;background:rgba(239,68,68,.10);border:1px solid rgba(239,68,68,.2)}
        .nex-auth-switch {display:flex;align-items:center;justify-content:center;flex-wrap:wrap;gap:6px;margin-top:22px;color:#a5a3bb;font-size:12px}
        .nex-auth-switch button {padding:3px;border:none;background:transparent;color:#c2a0ff;font-size:12px;font-weight:750;cursor:pointer}
        .nex-auth-security {display:flex;align-items:center;justify-content:center;gap:7px;margin-top:22px;padding-top:17px;border-top:1px solid rgba(255,255,255,.08);color:#8887a3;font-size:11px}
        .nex-spin {animation:nexSpin 1s linear infinite}
        @keyframes nexFadeIn {from{opacity:0}to{opacity:1}}
        @keyframes nexModalIn {from{opacity:0;transform:translateY(18px) scale(.97)}to{opacity:1;transform:translateY(0) scale(1)}}
        @keyframes nexSpin {to{transform:rotate(360deg)}}

        .nex-user-menu {display:flex;align-items:center;gap:10px}
        .nex-user-name {max-width:115px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;color:#e5dafa;font-size:13px;font-weight:700}
        .nex-user-avatar,.nex-profile-avatar,.nex-chat-avatar {display:grid;place-items:center;border-radius:50%;background:linear-gradient(135deg,#7651d6,#b36bea);color:white;font-weight:800}
        .nex-user-avatar {width:35px;height:35px;overflow:hidden}
        .nex-user-avatar img,.nex-profile-avatar img,.nex-public-avatar img {width:100%;height:100%;object-fit:cover;border-radius:50%}
        .nex-logout {display:flex;align-items:center;gap:6px;padding:9px 12px;border:1px solid rgba(255,255,255,.13);border-radius:10px;background:rgba(255,255,255,.05);color:#d6cce9;font-size:12px;cursor:pointer}
        .nex-profile-card {display:flex;align-items:center;gap:16px;max-width:850px;margin:25px auto;padding:20px;border:1px solid rgba(255,255,255,.12);border-radius:17px;background:rgba(255,255,255,.045)}
        .nex-profile-avatar {width:58px;height:58px;flex-shrink:0;font-size:23px;overflow:hidden}
        .nex-profile-info {min-width:0;flex:1}
        .nex-profile-info strong {color:white;font-size:16px}
        .nex-profile-info p {margin:5px 0 0;color:#aaa5c0;font-size:12px;overflow-wrap:anywhere}
        .nex-profile-buttons {display:flex;flex-wrap:wrap;gap:7px;margin-top:11px}
        .nex-small-button {display:inline-flex;align-items:center;gap:6px;padding:7px 10px;border:1px solid rgba(255,255,255,.12);border-radius:9px;background:rgba(255,255,255,.05);color:#d9d0ed;font-size:11px;cursor:pointer}
        .nex-role-label {display:inline-flex;padding:5px 10px;border-radius:20px;background:rgba(155,113,255,.13);color:#c5a5ff;font-size:10px;text-transform:uppercase;letter-spacing:1px}
        .nex-online-pill {display:inline-flex;align-items:center;gap:7px;padding:7px 11px;border:1px solid rgba(84,217,154,.2);border-radius:20px;background:rgba(84,217,154,.07);color:#8de4b3;font-size:11px}
        .nex-presence-dot {width:8px;height:8px;display:inline-block;border-radius:50%;background:#777}
        .nex-presence-dot.online {background:#54d99a;box-shadow:0 0 9px #54d99a}
        .nex-socket-label {display:flex;align-items:center;gap:6px;color:#a7a1bf;font-size:11px;margin-top:9px}
        .nex-dashboard-trigger {display:inline-flex;align-items:center;gap:7px;margin-top:9px;padding:8px 11px;border:1px solid rgba(184,143,255,.24);border-radius:9px;background:rgba(142,94,231,.1);color:#d4bbff;font-size:11px;cursor:pointer}
        .nex-chat-wrap {width:min(900px,calc(100% - 30px));margin:25px auto 45px;border:1px solid rgba(177,142,255,.19);border-radius:22px;overflow:hidden;background:linear-gradient(145deg,rgba(25,22,48,.97),rgba(12,15,31,.98));box-shadow:0 20px 70px rgba(0,0,0,.25);color:#fff}
        .nex-chat-header {display:flex;align-items:center;justify-content:space-between;gap:12px;padding:18px 20px;border-bottom:1px solid rgba(255,255,255,.08);background:rgba(255,255,255,.025)}
        .nex-chat-heading {display:flex;align-items:center;gap:12px;min-width:0}
        .nex-chat-avatar {width:43px;height:43px;flex-shrink:0;font-size:18px;overflow:hidden}
        .nex-chat-avatar img {width:100%;height:100%;object-fit:cover}
        .nex-chat-heading strong {display:block;font-size:14px}
        .nex-chat-heading small {display:block;margin-top:4px;color:#aaa5c0;font-size:11px}
        .nex-chat-online {display:inline-block;width:7px;height:7px;margin-right:5px;border-radius:50%;background:#54d99a;box-shadow:0 0 9px #54d99a}
        .nex-chat-connection {display:flex;align-items:center;gap:6px;color:#9f9bb8;font-size:11px;white-space:nowrap}
        .nex-chat-body {height:390px;overflow-y:auto;padding:20px;display:flex;flex-direction:column;gap:12px;background:radial-gradient(circle at 20% 20%,rgba(126,87,194,.08),transparent 40%),radial-gradient(circle at 80% 80%,rgba(73,93,180,.07),transparent 40%)}
        .nex-chat-empty {min-height:100%;display:flex;flex-direction:column;justify-content:center;align-items:center;text-align:center;color:#a9a4bf;gap:10px;padding:20px}
        .nex-chat-empty-icon {width:65px;height:65px;display:grid;place-items:center;border-radius:22px;color:#c5a5ff;background:rgba(151,111,245,.13);border:1px solid rgba(177,142,255,.16);margin-bottom:5px}
        .nex-chat-empty strong {color:#f0eaff;font-size:16px}
        .nex-chat-empty p {max-width:310px;margin:0;font-size:12px;line-height:1.7}
        .nex-chat-message {max-width:78%;display:flex;flex-direction:column;gap:5px;animation:nexMessageIn .2s ease}
        .nex-chat-message.mine {align-self:flex-end;align-items:flex-end}
        .nex-chat-message.theirs {align-self:flex-start;align-items:flex-start}
        .nex-chat-bubble {padding:11px 14px;border-radius:16px;font-size:var(--chat-font-size,13px);line-height:1.6;overflow-wrap:anywhere;white-space:pre-wrap}
        .nex-chat-message.mine .nex-chat-bubble {border-bottom-right-radius:5px;background:linear-gradient(120deg,#704bd0,#9658d8);color:white}
        .nex-chat-message.theirs .nex-chat-bubble {border:1px solid rgba(255,255,255,.08);border-bottom-left-radius:5px;background:rgba(255,255,255,.075);color:#eeeaf9}
        .nex-chat-time {color:#85819c;font-size:9px;padding:0 4px}
        .nex-typing {align-self:flex-start;padding:10px 13px;border-radius:14px;background:rgba(255,255,255,.07);color:#b7a9d9;font-size:11px}
        .nex-typing span {animation:nexBlink 1s infinite}
        @keyframes nexBlink {50%{opacity:.25}}
        @keyframes nexMessageIn {from{opacity:0;transform:translateY(6px)}to{opacity:1;transform:translateY(0)}}
        .nex-chat-error {margin:0 16px;padding:10px 12px;border-radius:10px;color:#ff9eae;background:rgba(239,68,68,.09);border:1px solid rgba(239,68,68,.17);font-size:11px}
        .nex-chat-notice {margin:0 16px;padding:9px 12px;border-radius:10px;color:#c5b5ee;background:rgba(139,92,246,.08);font-size:11px;text-align:center}
        .nex-chat-input-area {padding:14px 16px 16px;border-top:1px solid rgba(255,255,255,.08);background:rgba(255,255,255,.02)}
        .nex-chat-form {display:flex;align-items:center;gap:9px;padding:6px 7px 6px 14px;border:1px solid rgba(255,255,255,.12);border-radius:14px;background:rgba(255,255,255,.045)}
        .nex-chat-form:focus-within {border-color:rgba(164,127,255,.6)}
        .nex-chat-form input {flex:1;min-width:0;height:40px;border:none;outline:none;background:transparent;color:white;font:inherit;font-size:13px}
        .nex-chat-form input::placeholder {color:#77738e}
        .nex-chat-send {width:39px;height:39px;flex-shrink:0;display:grid;place-items:center;border:0;border-radius:11px;color:white;background:linear-gradient(135deg,#7651d6,#a35de8);cursor:pointer}
        .nex-chat-send:disabled {opacity:.35;cursor:not-allowed}
        .nex-chat-actions {display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:10px;margin-top:13px}
        .nex-chat-hint {color:#77738e;font-size:10px}
        .nex-chat-action-buttons {display:flex;flex-wrap:wrap;gap:8px}
        .nex-chat-action {display:flex;align-items:center;justify-content:center;gap:6px;min-height:37px;padding:0 12px;border:1px solid rgba(255,255,255,.12);border-radius:10px;color:#d9d0ed;background:rgba(255,255,255,.05);font-size:11px;font-weight:650;cursor:pointer}
        .nex-chat-action.primary {border:0;color:white;background:linear-gradient(110deg,#7651d6,#a35de8)}
        .nex-chat-action.danger {color:#ff9eae;border-color:rgba(239,68,68,.2)}
        .nex-chat-action:disabled {opacity:.4;cursor:not-allowed}
        .nex-discover-button {display:inline-flex;align-items:center;justify-content:center;gap:9px;padding:13px 21px;border:0;border-radius:12px;color:white;font-weight:750;background:linear-gradient(110deg,#7651d6,#a35de8);cursor:pointer;box-shadow:0 8px 25px rgba(127,79,218,.2)}
        .nex-discover-button:disabled {opacity:.5;cursor:not-allowed}

        .nex-modal-overlay {z-index:10000}
        .nex-modal-heading {margin:12px 0 23px}
        .nex-feature-icon {width:48px;height:48px;display:grid;place-items:center;margin-bottom:16px;border-radius:15px;background:rgba(151,111,245,.13);color:#c5a5ff}
        .nex-feature-icon.danger {background:rgba(239,68,68,.1);color:#ff9eae}
        .nex-feature-form input,.nex-feature-form textarea,.nex-feature-form select {width:100%;box-sizing:border-box;padding:13px;border:1px solid rgba(255,255,255,.13);border-radius:11px;outline:none;background:#17152c;color:white;font:inherit;font-size:13px}
        .nex-feature-form textarea {resize:vertical}
        .nex-feature-form input:focus,.nex-feature-form textarea:focus,.nex-feature-form select:focus {border-color:#9270ed}
        .nex-feature-form select option {background:#17152c;color:white}
        .nex-public-modal {text-align:center;padding-top:42px}
        .nex-public-avatar {width:95px;height:95px;display:grid;place-items:center;margin:0 auto 15px;border-radius:50%;overflow:hidden;background:linear-gradient(135deg,#7651d6,#b36bea);font-size:36px;font-weight:800}
        .nex-public-modal h2 {margin:8px 0;color:white}
        .nex-public-bio {margin:18px 0;color:#aaa5c0;font-size:13px;line-height:1.7;overflow-wrap:anywhere}
        .nex-public-status {display:flex;align-items:center;justify-content:center;gap:8px;color:#aaa5c0;font-size:11px}
        .nex-public-actions {display:flex;flex-direction:column;gap:10px;margin-top:22px}
        .nex-friend-badge {display:flex;align-items:center;justify-content:center;gap:7px;padding:12px;border-radius:11px;background:rgba(84,217,154,.1);color:#8de4b3;font-size:13px}
        .nex-danger-button {display:flex;align-items:center;justify-content:center;gap:8px;min-height:43px;border:1px solid rgba(255,100,120,.22);border-radius:11px;background:rgba(239,68,68,.08);color:#ff9eae;cursor:pointer}
        .nex-dashboard-overlay {position:fixed;inset:0;z-index:10001;background:rgba(4,5,17,.88);backdrop-filter:blur(14px);padding:15px;display:flex;justify-content:center;align-items:center}
        .nex-dashboard {width:min(1050px,100%);height:min(850px,95dvh);display:flex;flex-direction:column;overflow:hidden;border:1px solid rgba(177,142,255,.2);border-radius:20px;background:#101225;color:white;box-shadow:0 25px 90px rgba(0,0,0,.5)}
        .nex-dashboard-header {display:flex;align-items:center;justify-content:space-between;padding:19px 22px;border-bottom:1px solid rgba(255,255,255,.08)}
        .nex-dashboard-brand {display:flex;align-items:center;gap:12px}
        .nex-dashboard-brand strong,.nex-dashboard-brand small {display:block}
        .nex-dashboard-brand strong {font-size:15px}
        .nex-dashboard-brand small {margin-top:4px;color:#a98de6;font-size:9px;letter-spacing:1.4px}
        .nex-dashboard-tabs {display:flex;gap:8px;padding:13px 20px;border-bottom:1px solid rgba(255,255,255,.08);overflow-x:auto}
        .nex-dashboard-tabs button {display:flex;align-items:center;gap:7px;padding:10px 13px;border:1px solid transparent;border-radius:10px;background:transparent;color:#aaa5c0;font-size:12px;white-space:nowrap;cursor:pointer}
        .nex-dashboard-tabs button.active {border-color:rgba(177,142,255,.2);background:rgba(139,92,246,.13);color:#d7c3ff}
        .nex-dashboard-content {flex:1;overflow-y:auto;padding:23px}
        .nex-dashboard-content h2 {font-size:24px;margin:0 0 8px}
        .nex-dashboard-subtitle {color:#9995ae;font-size:12px;margin:0 0 22px}
        .nex-stat-grid {display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:13px;margin:20px 0}
        .nex-stat-card {display:flex;flex-direction:column;gap:10px;padding:18px;border:1px solid rgba(255,255,255,.09);border-radius:14px;background:rgba(255,255,255,.035);color:#b99aff}
        .nex-stat-card strong {font-size:27px;color:white}
        .nex-stat-card span {font-size:11px;color:#aaa5c0}
        .nex-dashboard-refresh {display:flex;align-items:center;gap:8px;padding:11px 14px;border:1px solid rgba(255,255,255,.12);border-radius:10px;background:rgba(255,255,255,.05);color:#ddd2f3;cursor:pointer}
        .nex-admin-list {display:flex;flex-direction:column;gap:10px}
        .nex-admin-row,.nex-report-card {display:flex;align-items:center;justify-content:space-between;gap:12px;padding:13px;border:1px solid rgba(255,255,255,.09);border-radius:12px;background:rgba(255,255,255,.035)}
        .nex-admin-user {display:flex;align-items:center;gap:10px;min-width:0}
        .nex-admin-avatar {width:37px;height:37px;display:grid;place-items:center;flex-shrink:0;border-radius:50%;background:linear-gradient(135deg,#7651d6,#b36bea);font-weight:800}
        .nex-admin-user strong,.nex-admin-user small {display:block;overflow-wrap:anywhere}
        .nex-admin-user strong {font-size:12px}
        .nex-admin-user small {margin-top:3px;color:#9995ae;font-size:10px}
        .nex-admin-actions {display:flex;align-items:center;flex-wrap:wrap;gap:6px}
        .nex-admin-actions button,.nex-admin-actions select {padding:8px 10px;border:1px solid rgba(255,255,255,.12);border-radius:8px;background:#19172e;color:#ddd2f3;font-size:10px;cursor:pointer}
        .nex-admin-actions button.danger {color:#ff9eae;border-color:rgba(239,68,68,.2)}
        .nex-report-card {align-items:flex-start}
        .nex-report-card strong {font-size:13px}
        .nex-report-card p {color:#aaa5c0;font-size:12px;overflow-wrap:anywhere}
        .nex-report-card small {color:#b99aff;font-size:10px}
        .nex-dashboard-loading {flex:1;display:flex;flex-direction:column;align-items:center;justify-content:center;color:#c5a5ff}
        .nex-dashboard-loading p {font-size:12px;color:#aaa5c0}
        .nex-app-notice {position:fixed;left:50%;bottom:22px;z-index:10005;transform:translateX(-50%);max-width:calc(100% - 30px);padding:12px 17px;border:1px solid rgba(177,142,255,.25);border-radius:12px;background:#211a3b;color:#eee5ff;font-size:12px;box-shadow:0 10px 35px rgba(0,0,0,.35);text-align:center}
        .nex-friends-section {width:min(850px,calc(100% - 30px));margin:30px auto}
        .nex-friends-grid {display:grid;grid-template-columns:repeat(auto-fill,minmax(220px,1fr));gap:12px;margin-top:16px}
        .nex-friend-card {display:flex;align-items:center;gap:11px;padding:13px;border:1px solid rgba(255,255,255,.1);border-radius:13px;background:rgba(255,255,255,.035)}
        .nex-friend-card .nex-admin-avatar {width:40px;height:40px}
        .nex-friend-card strong {display:block;color:white;font-size:12px}
        .nex-friend-card small {display:block;margin-top:4px;color:#9995ae;font-size:10px}
        .nex-friend-card button {margin-left:auto;padding:7px;border:1px solid rgba(255,255,255,.1);border-radius:8px;background:rgba(255,255,255,.05);color:#cbb6f3;cursor:pointer}
        .nex-request-card {display:flex;align-items:center;gap:10px;padding:12px;border:1px solid rgba(255,255,255,.09);border-radius:12px;background:rgba(255,255,255,.035)}
        .nex-request-card strong {font-size:12px}
        .nex-request-actions {display:flex;gap:6px;margin-left:auto}
        .nex-request-actions button {padding:7px 9px;border:0;border-radius:8px;background:#7651d6;color:white;font-size:10px;cursor:pointer}
        .nex-request-actions button:last-child {background:rgba(255,255,255,.09);color:#ccc}
        .nex-section-caption {color:#9995ae;font-size:11px;margin:6px 0 13px}
        .nex-chat-zoom {display:flex;align-items:center;gap:5px}
        .nex-chat-zoom button {width:29px;height:29px;display:grid;place-items:center;border:1px solid rgba(255,255,255,.1);border-radius:8px;background:rgba(255,255,255,.05);color:#cbb6f3;cursor:pointer}
        .nex-chat-zoom span {font-size:10px;color:#aaa5c0}
        @media(max-width:520px) {
          .nex-auth-modal,.nex-feature-modal {padding:25px 20px;border-radius:20px}
          .nex-auth-brand {margin-bottom:23px}
          .nex-user-name {display:none}
          .nex-profile-card {margin:20px 12px;padding:14px;flex-wrap:wrap}
          .nex-logout {padding:8px}
          .nex-chat-wrap {width:calc(100% - 20px);margin:20px auto 35px;border-radius:17px}
          .nex-chat-header {padding:14px}
          .nex-chat-body {height:55vh;min-height:300px;padding:14px}
          .nex-chat-message {max-width:88%}
          .nex-chat-actions {align-items:flex-start;flex-direction:column}
          .nex-chat-action-buttons {width:100%}
          .nex-chat-action {flex:1}
          .nex-dashboard-overlay {padding:6px}
          .nex-dashboard {height:97dvh;border-radius:14px}
          .nex-dashboard-content {padding:15px}
          .nex-stat-grid {grid-template-columns:1fr}
          .nex-admin-row,.nex-report-card {align-items:flex-start;flex-direction:column}
          .nex-admin-actions {width:100%}
          .nex-admin-actions button,.nex-admin-actions select {flex:1}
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
              {currentUser.avatar
                ? <img src={currentUser.avatar} alt="" />
                : getInitial(currentUser.username)}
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

        {/* LIVE COMMUNITY COUNTER */}

        <div className="nex-community-counter">
          <div className="nex-online-pill">
            <span className="nex-presence-dot online" />
            LIVE COMMUNITY
          </div>
          <strong>{onlineCount.toLocaleString()}</strong>
          <span>members online right now</span>
        </div>

        {/* PROFILE */}

        {currentUser && (
          <section className="nex-profile-card">
            <div className="nex-profile-avatar">
              {currentUser.avatar
                ? <img src={currentUser.avatar} alt="Your avatar" />
                : getInitial(currentUser.username)}
            </div>

            <div className="nex-profile-info">
              <strong>Welcome to NEXORA, {currentUser.username}!</strong>
              <p>{currentUser.bio || "Your story starts here."}</p>

              <div className="nex-socket-label">
                {socketStatus === "connected"
                  ? <><Wifi size={13} color="#54d99a" /> Chat server connected</>
                  : <><WifiOff size={13} /> Connecting to chat server...</>}
              </div>

              <div className="nex-profile-buttons">
                <button className="nex-small-button" onClick={() => setProfileEditing(true)}>
                  <Edit3 size={13} /> Edit Profile
                </button>

                <button className="nex-small-button" onClick={() => openPublicProfile(getId(currentUser))}>
                  <UserCircleRound size={13} /> View Profile
                </button>

                {isStaff && (
                  <button className="nex-dashboard-trigger" onClick={() => setDashboardOpen(true)}>
                    {isOwner ? <Crown size={14} /> : <LayoutDashboard size={14} />}
                    {isOwner ? "Owner Dashboard" : "Staff Dashboard"}
                  </button>
                )}
              </div>
            </div>

            <CheckCircle2 color="#65dba0" size={24} />
          </section>
        )}

        {/* DISCOVER */}

        <section className="discover-section" id="discover">
          <div className="section-heading">
            <span className="section-label">YOUR NEXT CONNECTION</span>
            <h2>One click. <span className="gradient-text">A new story.</span></h2>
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

          {/* CHAT */}

          {currentUser && (
            <section className="nex-chat-wrap" id="live-chat">
              <div className="nex-chat-header">
                <div className="nex-chat-heading">
                  <div className="nex-chat-avatar">
                    {stranger?.avatar
                      ? <img src={stranger.avatar} alt="" />
                      : stranger
                        ? getInitial(stranger.username)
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

              {matchStatus === "matched" && stranger && (
                <div className="nex-chat-user-tools">
                  <button onClick={() => openPublicProfile(getId(stranger))}>
                    <UserCircleRound size={14} /> View Profile
                  </button>

                  <button onClick={() => sendFriendRequest(getId(stranger))}>
                    <UserPlus size={14} /> Add Friend
                  </button>

                  <button onClick={() => setReportOpen(true)}>
                    <Flag size={14} /> Report
                  </button>

                  <button onClick={() => blockUser(getId(stranger))}>
                    <Ban size={14} /> Block
                  </button>
                </div>
              )}

              <div
                className="nex-chat-body"
                style={{ "--chat-font-size": `${chatZoom}px` }}
              >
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
                        String(message.senderId) ===
                        String(currentUser._id || currentUser.id);

                      return (
                        <div
                          className={`nex-chat-message ${isMine ? "mine" : "theirs"}`}
                          key={message.id || index}
                        >
                          <div className="nex-chat-bubble">
                            {message.message}
                          </div>

                          <span className="nex-chat-time">
                            {formatTime(message.timestamp)}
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

              {chatNotice && <div className="nex-chat-notice">{chatNotice}</div>}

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
                      <div className="nex-chat-zoom">
                        <button
                          onClick={() => setChatZoom((value) => Math.max(10, value - 1))}
                          title="Decrease text size"
                        >
                          <ZoomOut size={14} />
                        </button>
                        <span>{chatZoom}px</span>
                        <button
                          onClick={() => setChatZoom((value) => Math.min(22, value + 1))}
                          title="Increase text size"
                        >
                          <ZoomIn size={14} />
                        </button>
                      </div>

                      <button className="nex-chat-action danger" onClick={endChat}>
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

        {/* FRIENDS */}

        {currentUser && (
          <section className="nex-friends-section" id="friends">
            <div className="section-heading">
              <span className="section-label">YOUR CONNECTIONS</span>
              <h2>Your <span className="gradient-text">People.</span></h2>
              <p>Build your own circle of connections.</p>
            </div>

            <div className="nex-friends-block">
              <h3><UserPlus size={17} /> Incoming Requests ({incomingRequests.length})</h3>

              {incomingRequests.length === 0 ? (
                <p className="nex-section-caption">No new friend requests right now.</p>
              ) : (
                <div className="nex-friends-grid">
                  {incomingRequests.map((request) => {
                    const sender = request.sender || request.senderUser || {};
                    const requestId = getId(request);

                    return (
                      <div className="nex-request-card" key={requestId}>
                        <div className="nex-admin-avatar">
                          {getInitial(sender.username)}
                        </div>

                        <div>
                          <strong>{sender.username || "NEXORA Member"}</strong>
                        </div>

                        <div className="nex-request-actions">
                          <button
                            disabled={actionLoading}
                            onClick={() => respondFriendRequest(requestId, "accept")}
                          >
                            <Check size={13} /> Accept
                          </button>
                          <button
                            disabled={actionLoading}
                            onClick={() => respondFriendRequest(requestId, "reject")}
                          >
                            <X size={13} />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            <div className="nex-friends-block" style={{ marginTop: 28 }}>
              <h3><Heart size={17} /> Your Friends ({friends.length})</h3>

              {friends.length === 0 ? (
                <p className="nex-section-caption">
                  Your friends list is empty. Start meeting people and send friend requests!
                </p>
              ) : (
                <div className="nex-friends-grid">
                  {friends.map((friend) => (
                    <div className="nex-friend-card" key={getId(friend)}>
                      <div className="nex-admin-avatar">
                        {friend.avatar
                          ? <img src={friend.avatar} alt="" />
                          : getInitial(friend.username)}
                      </div>

                      <div>
                        <strong>{friend.username}</strong>
                        <small>
                          <span className={`nex-presence-dot ${friend.isOnline ? "online" : ""}`} />
                          {friend.isOnline ? " Online" : " Offline"}
                        </small>
                      </div>

                      <button
                        title="View profile"
                        onClick={() => openPublicProfile(getId(friend))}
                      >
                        <UserCircleRound size={16} />
                      </button>

                      <button
                        title="Remove friend"
                        onClick={() => removeFriend(getId(friend))}
                      >
                        <UserX size={16} />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="nex-friends-block" style={{ marginTop: 28 }}>
              <h3><Clock size={17} /> Sent Requests ({outgoingRequests.length})</h3>
              <p className="nex-section-caption">
                {outgoingRequests.length
                  ? "Your pending friend requests."
                  : "You have no pending outgoing requests."}
              </p>
            </div>
          </section>
        )}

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

          <div className="backend-status-row" style={{ marginTop: 10 }}>
            <span className="backend-status-dot online" />
            <strong>Online Members: {onlineCount}</strong>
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
      {renderProfileEditor()}
      {renderPublicProfile()}
      {renderReportModal()}
      {renderDashboard()}

      {appNotice && (
        <div className="nex-app-notice">
          {appNotice}
        </div>
      )}
    </div>
  );
}

export default App;
