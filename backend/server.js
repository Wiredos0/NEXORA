
require("dotenv").config();

const express = require("express");
const http = require("http");
const cors = require("cors");
const helmet = require("helmet");
const rateLimit = require("express-rate-limit");
const mongoose = require("mongoose");
const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");
const { Server } = require("socket.io");

const app = express();
app.set("trust proxy", 1);
const server = http.createServer(app);

const PORT = process.env.PORT || 10000;
const MONGODB_URI = process.env.MONGODB_URI;
const JWT_SECRET = process.env.JWT_SECRET;

const OWNER_EMAILS = (process.env.OWNER_EMAILS || "")
  .split(",")
  .map(email => email.trim().toLowerCase())
  .filter(Boolean);

const allowedOrigins = process.env.FRONTEND_URL
  ? process.env.FRONTEND_URL.split(",").map(origin => origin.trim())
  : "*";

const corsOptions = {
  origin: allowedOrigins,
  methods: ["GET", "POST", "PUT", "PATCH", "DELETE"],
  credentials: false
};

app.use(helmet());
app.use(cors(corsOptions));
app.use(express.json({ limit: "100kb" }));

// =====================================
// RATE LIMITING
// =====================================

const apiLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 150,
  standardHeaders: true,
  legacyHeaders: false
});

const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 10,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    success: false,
    message: "Too many authentication attempts. Please try again later."
  }
});

app.use("/api", apiLimiter);

// =====================================
// DATABASE MODELS
// =====================================

const userSchema = new mongoose.Schema(
  {
    username: {
      type: String,
      required: true,
      unique: true,
      minlength: 3,
      maxlength: 20,
      trim: true
    },

    email: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true
    },

    password: {
      type: String,
      required: true,
      select: false
    },

    dateOfBirth: {
      type: Date,
      required: true,
      select: false
    },

    bio: {
      type: String,
      default: "",
      maxlength: 160
    },

    avatar: {
      type: String,
      default: "",
      maxlength: 2048
    },

    role: {
      type: String,
      enum: ["user", "admin", "developer", "owner"],
      default: "user"
    },

    isOnline: {
      type: Boolean,
      default: false
    },

    isBanned: {
      type: Boolean,
      default: false
    },

    friends: [{
      type: mongoose.Schema.Types.ObjectId,
      ref: "User"
    }],

    blockedUsers: [{
      type: mongoose.Schema.Types.ObjectId,
      ref: "User"
    }]
  },
  { timestamps: true }
);

const User = mongoose.model("User", userSchema);

const friendRequestSchema = new mongoose.Schema(
  {
    sender: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true
    },

    receiver: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true
    },

    status: {
      type: String,
      enum: ["pending", "accepted", "rejected"],
      default: "pending"
    }
  },
  { timestamps: true }
);

friendRequestSchema.index(
  { sender: 1, receiver: 1 },
  { unique: true }
);

const FriendRequest = mongoose.model(
  "FriendRequest",
  friendRequestSchema
);

const reportSchema = new mongoose.Schema(
  {
    reporter: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true
    },

    reportedUser: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true
    },

    reason: {
      type: String,
      required: true,
      maxlength: 100
    },

    details: {
      type: String,
      default: "",
      maxlength: 1000
    },

    status: {
      type: String,
      enum: ["pending", "reviewed", "dismissed"],
      default: "pending"
    }
  },
  { timestamps: true }
);

const Report = mongoose.model("Report", reportSchema);

// =====================================
// HELPER FUNCTIONS
// =====================================

function calculateAge(dateOfBirth) {
  const today = new Date();

  let age =
    today.getUTCFullYear() -
    dateOfBirth.getUTCFullYear();

  const monthDifference =
    today.getUTCMonth() -
    dateOfBirth.getUTCMonth();

  if (
    monthDifference < 0 ||
    (monthDifference === 0 &&
      today.getUTCDate() < dateOfBirth.getUTCDate())
  ) {
    age--;
  }

  return age;
}

function createToken(userId) {
  return jwt.sign(
    { userId: userId.toString() },
    JWT_SECRET,
    { expiresIn: "7d" }
  );
}

async function syncOwnerRole(user) {
  if (
    user &&
    OWNER_EMAILS.includes(user.email.toLowerCase()) &&
    user.role !== "owner"
  ) {
    user.role = "owner";
    await user.save();
  }

  return user;
}

function publicUser(user) {
  return {
    id: user._id.toString(),
    username: user.username,
    bio: user.bio || "",
    avatar: user.avatar || "",
    role: user.role,
    isOnline: user.isOnline,
    createdAt: user.createdAt
  };
}

function strangerPublicProfile(user) {
  return {
    id: user._id.toString(),
    username: user.username,
    bio: user.bio || "",
    avatar: user.avatar || "",
    isOnline: user.isOnline
  };
}

function isBlockedBetween(firstUser, secondUser) {
  const firstId = secondUser._id.toString();
  const secondId = firstUser._id.toString();

  const firstBlocked = (firstUser.blockedUsers || [])
    .some(id => id.toString() === firstId);

  const secondBlocked = (secondUser.blockedUsers || [])
    .some(id => id.toString() === secondId);

  return firstBlocked || secondBlocked;
}

function validObjectId(id) {
  return mongoose.Types.ObjectId.isValid(id);
}

// =====================================
// ONLINE USER TRACKING
// =====================================

function getOnlineUserIds() {
  const ids = new Set();

  for (const socket of io.sockets.sockets.values()) {
    if (socket.data.userId) {
      ids.add(socket.data.userId);
    }
  }

  return ids;
}

function getOnlineCount() {
  return getOnlineUserIds().size;
}

function broadcastOnlineCount() {
  io.emit("online:count", {
    success: true,
    count: getOnlineCount()
  });
}

// =====================================
// SOCKET.IO
// =====================================

const io = new Server(server, {
  cors: corsOptions,
  maxHttpBufferSize: 1e6,
  pingTimeout: 60000,
  pingInterval: 25000
});

const waitingQueue = [];
const queuedUsers = new Set();
const activeMatches = new Map();

const MESSAGE_MAX_LENGTH = 2000;
const MESSAGE_WINDOW_MS = 5000;
const MESSAGE_MAX_COUNT = 8;

function removeFromQueue(socket) {
  const index = waitingQueue.findIndex(
    item => item.id === socket.id
  );

  if (index !== -1) {
    waitingQueue.splice(index, 1);
  }

  if (socket.data.userId) {
    queuedUsers.delete(socket.data.userId);
  }
}

function getPartner(socket) {
  const partnerId = activeMatches.get(socket.id);

  if (!partnerId) return null;

  return io.sockets.sockets.get(partnerId) || null;
}

function endMatch(socket, reason = "ended") {
  const partnerId = activeMatches.get(socket.id);

  if (!partnerId) return;

  const partner = io.sockets.sockets.get(partnerId);

  activeMatches.delete(socket.id);
  activeMatches.delete(partnerId);

  if (partner) {
    partner.emit("chat:ended", {
      success: true,
      reason
    });
  }

  socket.emit("chat:ended", {
    success: true,
    reason
  });
}

function connectStrangers(first, second) {
  if (
    !first ||
    !second ||
    !first.connected ||
    !second.connected
  ) {
    return false;
  }

  if (
    first.data.userId === second.data.userId ||
    activeMatches.has(first.id) ||
    activeMatches.has(second.id) ||
    isBlockedBetween(first.data.user, second.data.user)
  ) {
    return false;
  }

  activeMatches.set(first.id, second.id);
  activeMatches.set(second.id, first.id);

  first.emit("match:found", {
    success: true,
    stranger: strangerPublicProfile(second.data.user)
  });

  second.emit("match:found", {
    success: true,
    stranger: strangerPublicProfile(first.data.user)
  });

  console.log(
    "Strangers matched:",
    first.data.user.username,
    "<->",
    second.data.user.username
  );

  return true;
}

function addToMatchingQueue(socket) {
  if (!socket.connected) return;

  if (activeMatches.has(socket.id)) {
    return socket.emit("match:error", {
      success: false,
      message: "You are already chatting with someone."
    });
  }

  if (queuedUsers.has(socket.data.userId)) {
    return socket.emit("match:waiting", {
      success: true,
      message: "You are already waiting for a stranger."
    });
  }

  removeFromQueue(socket);

  socket.data.isSearching = true;
  queuedUsers.add(socket.data.userId);

  socket.emit("match:searching", {
    success: true,
    message: "Finding someone for you..."
  });

  while (waitingQueue.length > 0) {
    const candidate = waitingQueue.shift();

    if (!candidate || !candidate.connected) {
      if (candidate?.data?.userId) {
        queuedUsers.delete(candidate.data.userId);
      }
      continue;
    }

    queuedUsers.delete(candidate.data.userId);

    if (
      candidate.data.userId === socket.data.userId ||
      activeMatches.has(candidate.id)
    ) {
      continue;
    }

    if (isBlockedBetween(socket.data.user, candidate.data.user)) {
      queuedUsers.add(candidate.data.userId);
      waitingQueue.push(candidate);
      continue;
    }

    candidate.data.isSearching = false;
    socket.data.isSearching = false;

    if (connectStrangers(socket, candidate)) {
      return;
    }
  }

  waitingQueue.push(socket);

  socket.emit("match:waiting", {
    success: true,
    message: "Waiting for another person..."
  });
}

// =====================================
// SOCKET AUTHENTICATION
// =====================================

io.use(async (socket, next) => {
  try {
    const token = socket.handshake.auth?.token;

    if (!token) {
      return next(new Error("Authentication required."));
    }

    const decoded = jwt.verify(token, JWT_SECRET);

    let user = await User.findById(decoded.userId);

    if (!user || user.isBanned) {
      return next(new Error("Account unavailable."));
    }

    user = await syncOwnerRole(user);

    socket.data.userId = user._id.toString();
    socket.data.user = user;
    socket.data.isSearching = false;
    socket.data.messageTimestamps = [];

    next();

  } catch (error) {
    console.error("Socket authentication failed:", error.message);
    next(new Error("Invalid or expired token."));
  }
});

// =====================================
// SOCKET CONNECTION EVENTS
// =====================================

io.on("connection", async socket => {
  console.log(
    "Authenticated socket connected:",
    socket.data.user.username,
    socket.id
  );

  try {
    await User.findByIdAndUpdate(socket.data.userId, {
      isOnline: true
    });
  } catch (error) {
    console.error("Online status error:", error.message);
  }

  socket.emit("server:welcome", {
    success: true,
    message: "Welcome to NEXORA",
    username: socket.data.user.username
  });

  broadcastOnlineCount();

  socket.on("online:request", () => {
    socket.emit("online:count", {
      success: true,
      count: getOnlineCount()
    });
  });

  // FIND STRANGER

  socket.on("stranger:find", () => {
    if (activeMatches.has(socket.id)) {
      return socket.emit("match:error", {
        success: false,
        message: "End your current chat before finding another stranger."
      });
    }

    addToMatchingQueue(socket);
  });

  // STOP SEARCHING

  socket.on("stranger:stop", () => {
    removeFromQueue(socket);
    socket.data.isSearching = false;

    socket.emit("match:stopped", {
      success: true,
      message: "Stranger search stopped."
    });
  });

  // NEXT STRANGER

  socket.on("stranger:next", () => {
    removeFromQueue(socket);

    if (activeMatches.has(socket.id)) {
      endMatch(socket, "next");
    }

    socket.data.isSearching = false;
    addToMatchingQueue(socket);
  });

  // SEND MESSAGE

  socket.on("chat:message", payload => {
    const partner = getPartner(socket);

    if (!partner) {
      return socket.emit("chat:error", {
        success: false,
        message: "You are not connected to a stranger."
      });
    }

    const message =
      typeof payload?.message === "string"
        ? payload.message.trim()
        : "";

    if (!message || message.length > MESSAGE_MAX_LENGTH) {
      return socket.emit("chat:error", {
        success: false,
        message: `Message must be between 1 and ${MESSAGE_MAX_LENGTH} characters.`
      });
    }

    const now = Date.now();

    socket.data.messageTimestamps =
      socket.data.messageTimestamps.filter(
        timestamp => now - timestamp < MESSAGE_WINDOW_MS
      );

    if (
      socket.data.messageTimestamps.length >= MESSAGE_MAX_COUNT
    ) {
      return socket.emit("chat:error", {
        success: false,
        message: "You are sending messages too quickly."
      });
    }

    socket.data.messageTimestamps.push(now);

    const messageData = {
      id: `${socket.id}-${now}-${Math.random().toString(36).slice(2, 8)}`,
      senderId: socket.data.userId,
      senderUsername: socket.data.user.username,
      message,
      timestamp: new Date().toISOString()
    };

    partner.emit("chat:message", messageData);
    socket.emit("chat:message:sent", messageData);
  });

  // TYPING INDICATOR

  socket.on("chat:typing", payload => {
    const partner = getPartner(socket);

    if (!partner) return;

    partner.emit("chat:typing", {
      isTyping: Boolean(payload?.isTyping)
    });
  });

  // DISCONNECT

  socket.on("disconnect", async reason => {
    console.log(
      "Socket disconnected:",
      socket.data.user.username,
      reason
    );

    removeFromQueue(socket);

    if (activeMatches.has(socket.id)) {
      endMatch(socket, "stranger_disconnected");
    }

    socket.data.isSearching = false;

    try {
      const anotherConnection = Array.from(
        io.sockets.sockets.values()
      ).some(
        other =>
          other.id !== socket.id &&
          other.data.userId === socket.data.userId
      );

      if (!anotherConnection) {
        await User.findByIdAndUpdate(socket.data.userId, {
          isOnline: false
        });
      }
    } catch (error) {
      console.error("Offline status error:", error.message);
    }

    broadcastOnlineCount();
  });
});

// =====================================
// AUTHENTICATION MIDDLEWARE
// =====================================

async function authenticateToken(req, res, next) {
  try {
    const authHeader = req.headers.authorization;

    if (!authHeader || !authHeader.startsWith("Bearer ")) {
      return res.status(401).json({
        success: false,
        message: "Authentication token required."
      });
    }

    const token = authHeader.split(" ")[1];
    const decoded = jwt.verify(token, JWT_SECRET);

    let user = await User.findById(decoded.userId);

    if (!user || user.isBanned) {
      return res.status(401).json({
        success: false,
        message: "Account unavailable."
      });
    }

    user = await syncOwnerRole(user);

    req.userId = user._id.toString();
    req.user = user;

    next();

  } catch (error) {
    return res.status(401).json({
      success: false,
      message: "Invalid or expired authentication token."
    });
  }
}

function requireRoles(...roles) {
  return (req, res, next) => {
    if (!req.user || !roles.includes(req.user.role)) {
      return res.status(403).json({
        success: false,
        message: "You do not have permission to access this resource."
      });
    }

    next();
  };
}

const requireAdmin = requireRoles("owner", "admin", "developer");
const requireOwner = requireRoles("owner");

// =====================================
// BASIC ROUTES
// =====================================

app.get("/", (req, res) => {
  res.json({
    success: true,
    message: "Welcome to NEXORA API",
    tagline: "Meet Beyond Names."
  });
});

app.get("/api/health", (req, res) => {
  res.json({
    success: true,
    message: "NEXORA API is running",
    database:
      mongoose.connection.readyState === 1
        ? "connected"
        : "disconnected",
    timestamp: new Date().toISOString()
  });
});

// PUBLIC ONLINE COUNT

app.get("/api/online-count", (req, res) => {
  res.json({
    success: true,
    count: getOnlineCount()
  });
});

// =====================================
// REGISTRATION
// =====================================

app.post("/api/auth/register", authLimiter, async (req, res) => {
  try {
    const { username, email, password, dateOfBirth } = req.body;

    if (!username || !email || !password || !dateOfBirth) {
      return res.status(400).json({
        success: false,
        message: "All fields are required."
      });
    }

    const cleanUsername = String(username).trim().toLowerCase();
    const cleanEmail = String(email).trim().toLowerCase();
    const cleanPassword = String(password);

    if (!/^[a-z0-9_]{3,20}$/.test(cleanUsername)) {
      return res.status(400).json({
        success: false,
        message: "Username must be 3-20 characters and contain only letters, numbers or underscores."
      });
    }

    if (
      cleanEmail.length > 254 ||
      !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)
    ) {
      return res.status(400).json({
        success: false,
        message: "Please enter a valid email address."
      });
    }

    if (
      cleanPassword.length < 8 ||
      Buffer.byteLength(cleanPassword, "utf8") > 72
    ) {
      return res.status(400).json({
        success: false,
        message: "Password must contain at least 8 characters and no more than 72 bytes."
      });
    }

    if (
      typeof dateOfBirth !== "string" ||
      !/^\d{4}-\d{2}-\d{2}$/.test(dateOfBirth)
    ) {
      return res.status(400).json({
        success: false,
        message: "Please provide a valid date of birth."
      });
    }

    const birthDate = new Date(`${dateOfBirth}T00:00:00.000Z`);

    if (
      Number.isNaN(birthDate.getTime()) ||
      birthDate.toISOString().slice(0, 10) !== dateOfBirth
    ) {
      return res.status(400).json({
        success: false,
        message: "Invalid date of birth."
      });
    }

    if (calculateAge(birthDate) < 18) {
      return res.status(403).json({
        success: false,
        message: "You must be at least 18 years old to join NEXORA."
      });
    }

    const existingUser = await User.findOne({
      $or: [
        { username: cleanUsername },
        { email: cleanEmail }
      ]
    });

    if (existingUser) {
      return res.status(409).json({
        success: false,
        message: "Username or email is already registered."
      });
    }

    const hashedPassword = await bcrypt.hash(cleanPassword, 12);

    const user = await User.create({
      username: cleanUsername,
      email: cleanEmail,
      password: hashedPassword,
      dateOfBirth: birthDate,
      role: OWNER_EMAILS.includes(cleanEmail) ? "owner" : "user"
    });

    const token = createToken(user._id);

    return res.status(201).json({
      success: true,
      message: "Welcome to NEXORA! Your account has been created.",
      token,
      user: publicUser(user)
    });

  } catch (error) {
    console.error("Registration error:", error.message);

    if (error.code === 11000) {
      return res.status(409).json({
        success: false,
        message: "Username or email is already registered."
      });
    }

    return res.status(500).json({
      success: false,
      message: "Registration failed. Please try again."
    });
  }
});

// =====================================
// LOGIN
// =====================================

app.post("/api/auth/login", authLimiter, async (req, res) => {
  try {
    const { email, username, password } = req.body;

    const identifier = String(email || username || "")
      .trim()
      .toLowerCase();

    if (!identifier || !password || typeof password !== "string") {
      return res.status(400).json({
        success: false,
        message: "Username/email and password are required."
      });
    }

    let user = await User.findOne({
      $or: [
        { email: identifier },
        { username: identifier }
      ]
    }).select("+password");

    if (!user) {
      return res.status(401).json({
        success: false,
        message: "Invalid username/email or password."
      });
    }

    if (user.isBanned) {
      return res.status(403).json({
        success: false,
        message: "This account has been restricted."
      });
    }

    const passwordMatches = await bcrypt.compare(
      password,
      user.password
    );

    if (!passwordMatches) {
      return res.status(401).json({
        success: false,
        message: "Invalid username/email or password."
      });
    }

    user = await syncOwnerRole(user);

    const token = createToken(user._id);

    return res.json({
      success: true,
      message: "Login successful. Welcome back!",
      token,
      user: publicUser(user)
    });

  } catch (error) {
    console.error("Login error:", error.message);

    return res.status(500).json({
      success: false,
      message: "Login failed. Please try again."
    });
  }
});

// =====================================
// MY PROFILE
// =====================================

app.get("/api/auth/me", authenticateToken, async (req, res) => {
  return res.json({
    success: true,
    user: publicUser(req.user)
  });
});

app.patch("/api/auth/me", authenticateToken, async (req, res) => {
  try {
    const { bio, avatar } = req.body;
    const updates = {};

    if (bio !== undefined) {
      if (typeof bio !== "string" || bio.length > 160) {
        return res.status(400).json({
          success: false,
          message: "Bio must be a text of maximum 160 characters."
        });
      }

      updates.bio = bio.trim();
    }

    if (avatar !== undefined) {
      if (typeof avatar !== "string" || avatar.length > 2048) {
        return res.status(400).json({
          success: false,
          message: "Invalid avatar value."
        });
      }

      updates.avatar = avatar.trim();
    }

    const user = await User.findByIdAndUpdate(
      req.userId,
      { $set: updates },
      { new: true, runValidators: true }
    );

    if (!user || user.isBanned) {
      return res.status(404).json({
        success: false,
        message: "User account not found."
      });
    }

    return res.json({
      success: true,
      message: "Profile updated successfully.",
      user: publicUser(user)
    });

  } catch (error) {
    console.error("Profile update error:", error.message);

    return res.status(500).json({
      success: false,
      message: "Could not update profile."
    });
  }
});

// =====================================
// VIEW PUBLIC USER PROFILE
// =====================================

app.get("/api/users/:userId", authenticateToken, async (req, res) => {
  try {
    if (!validObjectId(req.params.userId)) {
      return res.status(400).json({
        success: false,
        message: "Invalid user ID."
      });
    }

    const user = await User.findById(req.params.userId);

    if (!user || user.isBanned) {
      return res.status(404).json({
        success: false,
        message: "User not found."
      });
    }

    if (user.blockedUsers.some(
      id => id.toString() === req.userId
    )) {
      return res.status(403).json({
        success: false,
        message: "This profile is unavailable."
      });
    }

    return res.json({
      success: true,
      user: strangerPublicProfile(user)
    });

  } catch (error) {
    console.error("Public profile error:", error.message);

    return res.status(500).json({
      success: false,
      message: "Could not load profile."
    });
  }
});

// =====================================
// FRIEND REQUESTS
// =====================================

app.post("/api/friends/requests", authenticateToken, async (req, res) => {
  try {
    const { userId } = req.body;

    if (!validObjectId(userId) || userId === req.userId) {
      return res.status(400).json({
        success: false,
        message: "Invalid friend request."
      });
    }

    const target = await User.findById(userId);

    if (!target || target.isBanned) {
      return res.status(404).json({
        success: false,
        message: "User not found."
      });
    }

    if (isBlockedBetween(req.user, target)) {
      return res.status(403).json({
        success: false,
        message: "Friend request unavailable."
      });
    }

    if (
      req.user.friends.some(id => id.toString() === userId)
    ) {
      return res.status(409).json({
        success: false,
        message: "You are already friends."
      });
    }

    const existing = await FriendRequest.findOne({
      $or: [
        { sender: req.userId, receiver: userId, status: "pending" },
        { sender: userId, receiver: req.userId, status: "pending" }
      ]
    });

    if (existing) {
      return res.status(409).json({
        success: false,
        message: "A pending friend request already exists."
      });
    }

    const request = await FriendRequest.create({
      sender: req.userId,
      receiver: userId
    });

    return res.status(201).json({
      success: true,
      message: "Friend request sent.",
      request: {
        id: request._id,
        status: request.status
      }
    });

  } catch (error) {
    console.error("Friend request error:", error.message);

    return res.status(500).json({
      success: false,
      message: "Could not send friend request."
    });
  }
});

app.get("/api/friends/requests", authenticateToken, async (req, res) => {
  try {
    const type = req.query.type === "outgoing"
      ? "outgoing"
      : "incoming";

    const filter = type === "outgoing"
      ? { sender: req.userId }
      : { receiver: req.userId };

    const requests = await FriendRequest.find({
      ...filter,
      status: "pending"
    })
      .populate("sender", "username bio avatar isOnline")
      .populate("receiver", "username bio avatar isOnline")
      .sort({ createdAt: -1 })
      .limit(100);

    return res.json({
      success: true,
      requests: requests.map(request => ({
        id: request._id,
        status: request.status,
        createdAt: request.createdAt,
        user: strangerPublicProfile(
          type === "outgoing" ? request.receiver : request.sender
        )
      }))
    });

  } catch (error) {
    console.error("Friend request list error:", error.message);

    return res.status(500).json({
      success: false,
      message: "Could not load friend requests."
    });
  }
});

app.patch("/api/friends/requests/:requestId", authenticateToken, async (req, res) => {
  try {
    const { action } = req.body;

    if (!["accept", "reject"].includes(action)) {
      return res.status(400).json({
        success: false,
        message: "Invalid request action."
      });
    }

    const request = await FriendRequest.findOne({
      _id: req.params.requestId,
      receiver: req.userId,
      status: "pending"
    });

    if (!request) {
      return res.status(404).json({
        success: false,
        message: "Friend request not found."
      });
    }

    if (action === "reject") {
      request.status = "rejected";
      await request.save();

      return res.json({
        success: true,
        message: "Friend request rejected."
      });
    }

    const sender = await User.findById(request.sender);
    const receiver = await User.findById(request.receiver);

    if (
      !sender ||
      !receiver ||
      sender.isBanned ||
      receiver.isBanned ||
      isBlockedBetween(sender, receiver)
    ) {
      return res.status(403).json({
        success: false,
        message: "This friend request is unavailable."
      });
    }

    await User.updateOne(
      { _id: sender._id },
      { $addToSet: { friends: receiver._id } }
    );

    await User.updateOne(
      { _id: receiver._id },
      { $addToSet: { friends: sender._id } }
    );

    request.status = "accepted";
    await request.save();

    return res.json({
      success: true,
      message: "Friend request accepted."
    });

  } catch (error) {
    console.error("Friend request action error:", error.message);

    return res.status(500).json({
      success: false,
      message: "Could not update friend request."
    });
  }
});

app.get("/api/friends", authenticateToken, async (req, res) => {
  try {
    const user = await User.findById(req.userId)
      .populate("friends", "username bio avatar isOnline isBanned");

    const friends = (user?.friends || [])
      .filter(friend => friend && !friend.isBanned)
      .map(strangerPublicProfile);

    return res.json({
      success: true,
      friends
    });

  } catch (error) {
    console.error("Friends list error:", error.message);

    return res.status(500).json({
      success: false,
      message: "Could not load friends."
    });
  }
});

app.delete("/api/friends/:userId", authenticateToken, async (req, res) => {
  try {
    const friendId = req.params.userId;

    if (!validObjectId(friendId)) {
      return res.status(400).json({
        success: false,
        message: "Invalid user ID."
      });
    }

    await User.updateOne(
      { _id: req.userId },
      { $pull: { friends: friendId } }
    );

    await User.updateOne(
      { _id: friendId },
      { $pull: { friends: req.userId } }
    );

    return res.json({
      success: true,
      message: "Friend removed."
    });

  } catch (error) {
    console.error("Remove friend error:", error.message);

    return res.status(500).json({
      success: false,
      message: "Could not remove friend."
    });
  }
});

// =====================================
// BLOCK / UNBLOCK USERS
// =====================================

app.post("/api/users/:userId/block", authenticateToken, async (req, res) => {
  try {
    const targetId = req.params.userId;

    if (!validObjectId(targetId) || targetId === req.userId) {
      return res.status(400).json({
        success: false,
        message: "Invalid user."
      });
    }

    const target = await User.findById(targetId);

    if (!target) {
      return res.status(404).json({
        success: false,
        message: "User not found."
      });
    }

    await User.updateOne(
      { _id: req.userId },
      {
        $addToSet: { blockedUsers: targetId },
        $pull: { friends: targetId }
      }
    );

    await User.updateOne(
      { _id: targetId },
      { $pull: { friends: req.userId } }
    );

    await FriendRequest.deleteMany({
      $or: [
        { sender: req.userId, receiver: targetId },
        { sender: targetId, receiver: req.userId }
      ]
    });

    return res.json({
      success: true,
      message: "User blocked."
    });

  } catch (error) {
    console.error("Block user error:", error.message);

    return res.status(500).json({
      success: false,
      message: "Could not block user."
    });
  }
});

app.delete("/api/users/:userId/block", authenticateToken, async (req, res) => {
  try {
    await User.updateOne(
      { _id: req.userId },
      { $pull: { blockedUsers: req.params.userId } }
    );

    return res.json({
      success: true,
      message: "User unblocked."
    });

  } catch (error) {
    console.error("Unblock user error:", error.message);

    return res.status(500).json({
      success: false,
      message: "Could not unblock user."
    });
  }
});

// =====================================
// REPORT USER
// =====================================

app.post("/api/reports", authenticateToken, async (req, res) => {
  try {
    const { reportedUserId, reason, details } = req.body;

    const allowedReasons = [
      "Harassment",
      "Spam",
      "Inappropriate content",
      "Fake account",
      "Underage user",
      "Other"
    ];

    if (
      !validObjectId(reportedUserId) ||
      reportedUserId === req.userId ||
      !allowedReasons.includes(reason)
    ) {
      return res.status(400).json({
        success: false,
        message: "Invalid report information."
      });
    }

    const target = await User.findById(reportedUserId);

    if (!target) {
      return res.status(404).json({
        success: false,
        message: "Reported user not found."
      });
    }

    const report = await Report.create({
      reporter: req.userId,
      reportedUser: reportedUserId,
      reason,
      details: typeof details === "string"
        ? details.slice(0, 1000)
        : ""
    });

    return res.status(201).json({
      success: true,
      message: "Report submitted. Our team will review it.",
      reportId: report._id
    });

  } catch (error) {
    console.error("Report submission error:", error.message);

    return res.status(500).json({
      success: false,
      message: "Could not submit report."
    });
  }
});

// =====================================
// ADMIN OVERVIEW
// =====================================

app.get(
  "/api/admin/overview",
  authenticateToken,
  requireAdmin,
  async (req, res) => {
    try {
      const [
        totalUsers,
        bannedUsers,
        pendingReports
      ] = await Promise.all([
        User.countDocuments(),
        User.countDocuments({ isBanned: true }),
        Report.countDocuments({ status: "pending" })
      ]);

      return res.json({
        success: true,
        overview: {
          totalUsers,
          onlineUsers: getOnlineCount(),
          bannedUsers,
          pendingReports
        }
      });

    } catch (error) {
      console.error("Admin overview error:", error.message);

      return res.status(500).json({
        success: false,
        message: "Could not load admin overview."
      });
    }
  }
);

// =====================================
// ADMIN USER LIST
// =====================================

app.get(
  "/api/admin/users",
  authenticateToken,
  requireAdmin,
  async (req, res) => {
    try {
      const page = Math.max(1, Number(req.query.page) || 1);
      const limit = Math.min(50, Math.max(1, Number(req.query.limit) || 20));
      const skip = (page - 1) * limit;

      const [users, total] = await Promise.all([
        User.find()
          .select("username email role isOnline isBanned createdAt")
          .sort({ createdAt: -1 })
          .skip(skip)
          .limit(limit),
        User.countDocuments()
      ]);

      return res.json({
        success: true,
        users,
        pagination: {
          page,
          limit,
          total,
          pages: Math.ceil(total / limit)
        }
      });

    } catch (error) {
      console.error("Admin users error:", error.message);

      return res.status(500).json({
        success: false,
        message: "Could not load users."
      });
    }
  }
);

// =====================================
// ADMIN BAN / UNBAN / ROLE MANAGEMENT
// =====================================

app.patch(
  "/api/admin/users/:userId",
  authenticateToken,
  requireAdmin,
  async (req, res) => {
    try {
      const { action, role } = req.body;
      const target = await User.findById(req.params.userId);

      if (!target) {
        return res.status(404).json({
          success: false,
          message: "User not found."
        });
      }

      if (target._id.toString() === req.userId) {
        return res.status(403).json({
          success: false,
          message: "You cannot change your own account here."
        });
      }

      if (target.role === "owner") {
        return res.status(403).json({
          success: false,
          message: "Owner account cannot be modified through this action."
        });
      }

      if (action === "ban" || action === "unban") {
        target.isBanned = action === "ban";
        await target.save();

        if (target.isBanned) {
          for (const socket of io.sockets.sockets.values()) {
            if (socket.data.userId === target._id.toString()) {
              socket.disconnect(true);
            }
          }
        }

        return res.json({
          success: true,
          message: action === "ban"
            ? "User banned successfully."
            : "User unbanned successfully."
        });
      }

      if (action === "role") {
        if (req.user.role !== "owner") {
          return res.status(403).json({
            success: false,
            message: "Only the owner can change staff roles."
          });
        }

        if (!["user", "admin", "developer"].includes(role)) {
          return res.status(400).json({
            success: false,
            message: "Invalid role."
          });
        }

        target.role = role;
        await target.save();

        return res.json({
          success: true,
          message: "User role updated.",
          user: {
            id: target._id,
            username: target.username,
            role: target.role
          }
        });
      }

      return res.status(400).json({
        success: false,
        message: "Unknown admin action."
      });

    } catch (error) {
      console.error("Admin user action error:", error.message);

      return res.status(500).json({
        success: false,
        message: "Could not update user."
      });
    }
  }
);

// =====================================
// ADMIN REPORT MANAGEMENT
// =====================================

app.get(
  "/api/admin/reports",
  authenticateToken,
  requireAdmin,
  async (req, res) => {
    try {
      const reports = await Report.find()
        .populate("reporter", "username")
        .populate("reportedUser", "username")
        .sort({ createdAt: -1 })
        .limit(100);

      return res.json({
        success: true,
        reports
      });

    } catch (error) {
      console.error("Admin reports error:", error.message);

      return res.status(500).json({
        success: false,
        message: "Could not load reports."
      });
    }
  }
);

app.patch(
  "/api/admin/reports/:reportId",
  authenticateToken,
  requireAdmin,
  async (req, res) => {
    try {
      const { status } = req.body;

      if (!["reviewed", "dismissed"].includes(status)) {
        return res.status(400).json({
          success: false,
          message: "Invalid report status."
        });
      }

      const report = await Report.findByIdAndUpdate(
        req.params.reportId,
        { status },
        { new: true }
      );

      if (!report) {
        return res.status(404).json({
          success: false,
          message: "Report not found."
        });
      }

      return res.json({
        success: true,
        message: "Report updated."
      });

    } catch (error) {
      console.error("Admin report update error:", error.message);

      return res.status(500).json({
        success: false,
        message: "Could not update report."
      });
    }
  }
);

// =====================================
// 404 HANDLER
// =====================================

app.use((req, res) => {
  res.status(404).json({
    success: false,
    message: "Route not found."
  });
});

// =====================================
// GLOBAL ERROR HANDLER
// =====================================

app.use((err, req, res, next) => {
  console.error("Server error:", err.message);

  res.status(err.status || 500).json({
    success: false,
    message: "Internal server error."
  });
});

// =====================================
// START SERVER
// =====================================

async function startServer() {
  try {
    if (!MONGODB_URI) {
      throw new Error("MONGODB_URI is missing.");
    }

    if (!JWT_SECRET || JWT_SECRET.length < 32) {
      throw new Error("JWT_SECRET is missing or too short.");
    }

    console.log("Connecting to NEXORA MongoDB...");

    await mongoose.connect(MONGODB_URI, {
      serverSelectionTimeoutMS: 15000
    });

    console.log("NEXORA MongoDB connected!");
    console.log("Database:", mongoose.connection.name);

    server.listen(PORT, "0.0.0.0", () => {
      console.log(`NEXORA API running on port ${PORT}`);
    });

  } catch (error) {
    console.error("Startup error:", error.message);
    process.exit(1);
  }
}

// =====================================
// GRACEFUL SHUTDOWN
// =====================================

let isShuttingDown = false;

async function shutdown() {
  if (isShuttingDown) return;
  isShuttingDown = true;

  console.log("Shutting down NEXORA...");

  io.close();

  server.close(async () => {
    try {
      await mongoose.disconnect();
      console.log("MongoDB disconnected.");
      process.exit(0);
    } catch (error) {
      console.error("Shutdown error:", error.message);
      process.exit(1);
    }
  });
}

process.on("SIGTERM", shutdown);
process.on("SIGINT", shutdown);

// =====================================
// START APPLICATION
// =====================================

startServer();
