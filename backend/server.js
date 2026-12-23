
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
const server = http.createServer(app);

const PORT = process.env.PORT || 10000;
const MONGODB_URI = process.env.MONGODB_URI;
const JWT_SECRET = process.env.JWT_SECRET;

// =====================================
// SECURITY & CORS
// =====================================

const allowedOrigins = process.env.FRONTEND_URL
  ? process.env.FRONTEND_URL.split(",").map(origin => origin.trim())
  : "*";

const corsOptions = {
  origin: allowedOrigins,
  methods: ["GET", "POST", "PUT", "PATCH", "DELETE"],
  credentials: false
};

app.use(cors(corsOptions));
app.use(helmet());
app.use(express.json({ limit: "100kb" }));

// =====================================
// RATE LIMITING
// =====================================

const apiLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 100,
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
// SOCKET.IO
// =====================================

const io = new Server(server, {
  cors: corsOptions,
  maxHttpBufferSize: 1e6,
  pingTimeout: 60000,
  pingInterval: 25000
});

io.on("connection", socket => {
  console.log("Socket connected:", socket.id);

  socket.emit("server:welcome", {
    success: true,
    message: "Welcome to NEXORA",
    socketId: socket.id
  });

  socket.on("disconnect", reason => {
    console.log("Socket disconnected:", socket.id, reason);
  });
});

// =====================================
// USER MODEL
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
      required: true
    },

    bio: {
      type: String,
      default: "",
      maxlength: 160
    },

    avatar: {
      type: String,
      default: ""
    },

    isOnline: {
      type: Boolean,
      default: false
    },

    isBanned: {
      type: Boolean,
      default: false
    }
  },
  {
    timestamps: true
  }
);

const User = mongoose.model("User", userSchema);

// =====================================
// HELPER FUNCTIONS
// =====================================

function calculateAge(dateOfBirth) {
  const today = new Date();

  let age = today.getUTCFullYear() - dateOfBirth.getUTCFullYear();

  const monthDifference =
    today.getUTCMonth() - dateOfBirth.getUTCMonth();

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

function publicUser(user) {
  return {
    id: user._id,
    username: user.username,
    email: user.email,
    dateOfBirth: user.dateOfBirth,
    bio: user.bio,
    avatar: user.avatar,
    isOnline: user.isOnline,
    createdAt: user.createdAt
  };
}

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

    req.userId = decoded.userId;

    next();
  } catch (error) {
    return res.status(401).json({
      success: false,
      message: "Invalid or expired authentication token."
    });
  }
}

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

// =====================================
// USER REGISTRATION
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

    const age = calculateAge(birthDate);

    if (age < 18) {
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
      dateOfBirth: birthDate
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
// USER LOGIN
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

    const user = await User.findOne({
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
// GET MY PROFILE
// =====================================

app.get("/api/auth/me", authenticateToken, async (req, res) => {
  try {
    const user = await User.findById(req.userId);

    if (!user || user.isBanned) {
      return res.status(404).json({
        success: false,
        message: "User account not found."
      });
    }

    return res.json({
      success: true,
      user: publicUser(user)
    });

  } catch (error) {
    console.error("Profile error:", error.message);

    return res.status(500).json({
      success: false,
      message: "Could not load profile."
    });
  }
});

// =====================================
// UPDATE MY PROFILE
// =====================================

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

      updates.avatar = avatar;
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
