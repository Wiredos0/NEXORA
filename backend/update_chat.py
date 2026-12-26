import sys, shutil

path = sys.argv[1] if len(sys.argv) > 1 else "server.js"
s = open(path, encoding="utf-8").read().replace("\r\n", "\n")
assert '"chat:react"' not in s, "Already updated"

def rep(old, new):
    global s
    assert s.count(old) == 1, "Not found once: " + old
    s = s.replace(old, new)

rep('''      message,
      timestamp:''', '''      message,
      replyTo: typeof payload?.replyTo === "string"
        ? payload.replyTo.slice(0, 80)
        : undefined,
      timestamp:''')

rep('''  // TYPING INDICATOR''', '''  // SEEN AND REACTIONS

  socket.on("chat:seen", payload => {
    if (typeof payload?.id !== "string") return;
    getPartner(socket)?.emit("chat:seen", { id: payload.id.slice(0, 80) });
  });

  socket.on("chat:react", payload => {
    const allowed = ["", "❤️", "😂", "😮", "😢", "👍"];
    if (typeof payload?.id !== "string" || !allowed.includes(payload.emoji)) return;
    getPartner(socket)?.emit("chat:react", {
      id: payload.id.slice(0, 80),
      emoji: payload.emoji
    });
  });

  // TYPING INDICATOR''')

shutil.copy(path, path + ".chat.bak")
open(path, "w", encoding="utf-8").write(s)
print("Updated", path)
