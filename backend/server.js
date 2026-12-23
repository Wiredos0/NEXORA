
require("dotenv").config();

const express = require("express");
const http = require("http");
const cors = require("cors");
const helmet = require("helmet");
const rateLimit = require("express-rate-limit");
const { Server } = require("socket.io");

const app = express();
const server = http.createServer(app);

const PORT = process.env.PORT || 10000;

const allowedOrigins = process.env.FRONTEND_URL
  ? process.env.FRONTEND_URL.split(",").map(origin => origin.trim())
  : "*";

app.use(helmet());
app.use(express.json({ limit: "100kb" }));

app.use(cors({
  origin: allowedOrigins,
  methods: ["GET", "POST"]
}));

const apiLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 100,
  standardHeaders: "draft-7",
  legacyHeaders: false
});

app.use("/api", apiLimiter);

// Server health check
app.get("/", (req, res) => {
  res.json({
    success: true,
    app: "NEXORA",
    message: "Meet Beyond Names.",
    status: "online",
    version: "1.0.0"
  });
});

// API health check
app.get("/api/health", (req, res) => {
  res.json({
    success: true,
    message: "NEXORA API is running",
    timestamp: new Date().toISOString()
  });
});

// Socket.IO server
const io = new Server(server, {
  cors: {
    origin: allowedOrigins,
    methods: ["GET", "POST"]
  },
  maxHttpBufferSize: 1e6,
  pingInterval: 25000,
  pingTimeout: 20000
});

io.on("connection", (socket) => {
  console.log("NEXORA client connected:", socket.id);

  socket.emit("server:welcome", {
    message: "Welcome to NEXORA!",
    connected: true
  });

  socket.on("disconnect", (reason) => {
    console.log("Client disconnected:", socket.id, reason);
  });
});

// 404 handler
app.use((req, res) => {
  res.status(404).json({
    success: false,
    message: "Route not found"
  });
});

// Error handler
app.use((err, req, res, next) => {
  console.error("Server error:", err.message);

  res.status(err.status || 500).json({
    success: false,
    message: "Something went wrong"
  });
});

server.listen(PORT, "0.0.0.0", () => {
  console.log("--------------------------------");
  console.log("      NEXORA BACKEND");
  console.log("--------------------------------");
  console.log(`Server running on port ${PORT}`);
  console.log("Status: ONLINE");
  console.log("--------------------------------");
});
