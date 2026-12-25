// Server side. Call attachChat(io) after your socket auth middleware.
const { randomUUID } = require("crypto");

module.exports = function attachChat(io, { saveReport = console.log } = {}) {
  const waiting = new Set();
  const blocked = new Set(); // in memory: move to your database
  const userId = (s) => String(s.user?.id || s.user?._id || s.userId || "");
  const pairKey = (a, b) => [userId(a), userId(b)].sort().join(":");

  const leave = (socket) => {
    waiting.delete(socket);
    const partner = socket.data.partner;
    if (!partner) return;
    socket.data.partner = partner.data.partner = null;
    socket.emit("chat:ended");
    partner.emit("chat:ended");
  };

  io.on("connection", (socket) => {
    if (!userId(socket)) return; // unauthenticated sockets cannot chat

    socket.on("chat:find", () => {
      const now = Date.now();
      if (now - (socket.data.lastFind || 0) < 1000) {
        return socket.emit("chat:notice", "Wait a second, then try again.");
      }
      socket.data.lastFind = now;
      leave(socket);
      const partner = [...waiting].find(
        (s) => userId(s) !== userId(socket) && !blocked.has(pairKey(s, socket))
      );
      if (!partner) {
        waiting.add(socket);
        return socket.emit("chat:waiting");
      }
      waiting.delete(partner);
      socket.data.partner = partner;
      partner.data.partner = socket;
      socket.emit("chat:matched", { name: partner.user?.username || "Stranger" });
      partner.emit("chat:matched", { name: socket.user?.username || "Stranger" });
    });

    socket.on("chat:message", (value, ack) => {
      if (typeof ack !== "function") return;
      const partner = socket.data.partner;
      const text = typeof value === "string" ? value.trim().slice(0, 500) : "";
      const now = Date.now();
      if (!partner || !text) return ack({ ok: false, message: "No one to send to." });
      if (now - (socket.data.lastSent || 0) < 400) return ack({ ok: false, message: "Slow down a little." });
      socket.data.lastSent = now;
      const id = randomUUID();
      partner.emit("chat:message", { id, text, from: "them" });
      ack({ ok: true, message: { id, text, from: "me" } });
    });

    socket.on("chat:typing", () => socket.data.partner?.emit("chat:typing"));

    const block = () => {
      const partner = socket.data.partner;
      if (!partner) return;
      blocked.add(pairKey(socket, partner));
      leave(socket);
    };
    socket.on("chat:block", block);
    socket.on("chat:report", async (reason) => {
      const partner = socket.data.partner;
      if (!partner) return;
      const report = { reporter: userId(socket), reported: userId(partner), reason: String(reason).slice(0, 100), at: new Date() };
      block();
      try {
        await saveReport(report);
        socket.emit("chat:notice", "Report sent. That person is blocked.");
      } catch {
        socket.emit("chat:notice", "Blocked, but the report was not saved.");
      }
    });

    socket.on("chat:leave", () => leave(socket));
    socket.on("disconnect", () => leave(socket));
  });
};
