
require("dotenv").config();

const express = require("express");
const http = require("http");
const cors = require("cors");
const helmet = require("helmet");
const rateLimit = require("express-rate-limit");
const { Server } = require("socket.io");
const mongoose = require("mongoose");

const app = express();
const server = http.createServer(app);

const PORT = process.env.PORT || 10000;
const MONGODB_URI = process.env.MONGODB_URI;

// ===============================
// CORS CONFIGURATION
// ===============================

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

// ===============================
// RATE LIMITER
// ===============================

const apiLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 100,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    success: false,
    message: "Too many requests. Please try again later."
  }
});

app.use("/api", apiLimiter);

// ===============================
// SOCKET.IO
// ===============================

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

// ===============================
// HEALTH ROUTES
// ===============================

app.get("/", (req, res) => {
  res.json({
    success: true,
    message: "Welcome to NEXORA API",
    tagline: "Meet Beyond Names."
  });
});

app.get("/api/health", (req, res) => {
  const dbConnected = mongoose.connection.readyState === 1;

  res.status(200).json({
    success: true,
    message: "NEXORA API is running",
    database: dbConnected ? "connected" : "disconnected",
    timestamp: new Date().toISOString()
  });
});

// ===============================
// 404 HANDLER
// ===============================

app.use((req, res) => {
  res.status(404).json({
    success: false,
    message: "Route not found"
  });
});

// ===============================
// ERROR HANDLER
// ===============================

app.use((err, req, res, next) => {
  console.error("Server error:", err.message);

  res.status(err.status || 500).json({
    success: false,
    message: "Internal server error"
  });
});

// ===============================
// MONGODB CONNECTION
// ===============================

async function startServer() {
  try {
    if (!MONGODB_URI) {
      throw new Error("MONGODB_URI is missing from environment variables");
    }

    console.log("Connecting to NEXORA MongoDB...");

    await mongoose.connect(MONGODB_URI, {
      serverSelectionTimeoutMS: 15000
    });

    console.log("NEXORA MongoDB connected successfully!");
    console.log("Database:", mongoose.connection.name);

    server.listen(PORT, "0.0.0.0", () => {
      console.log(`NEXORA API running on port ${PORT}`);
    });

  } catch (error) {
    console.error("Startup error:", error.message);
    process.exit(1);
  }
}

// ===============================
// GRACEFUL SHUTDOWN
// ===============================

async function shutdown() {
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

// ===============================
// START APPLICATION
// ===============================

startServer();
