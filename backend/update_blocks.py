import sys, shutil

path = sys.argv[1] if len(sys.argv) > 1 else "server.js"
s = open(path, encoding="utf-8").read().replace("\r\n", "\n")
assert '"/api/blocks"' not in s, "Already updated"

marker = 'app.post("/api/users/:userId/block"'
assert s.count(marker) == 1, "server.js does not match"

route = '''app.get("/api/blocks", authenticateToken, async (req, res) => {
  try {
    const user = await User.findById(req.userId)
      .populate("blockedUsers", "username avatar");

    return res.json({
      success: true,
      users: user.blockedUsers.filter(Boolean).map(blocked => ({
        id: blocked._id.toString(),
        username: blocked.username,
        avatar: blocked.avatar || ""
      }))
    });
  } catch (error) {
    console.error("Block list error:", error.message);
    return res.status(500).json({
      success: false,
      message: "Could not load blocked users."
    });
  }
});

'''

shutil.copy(path, path + ".blocks.bak")
open(path, "w", encoding="utf-8").write(s.replace(marker, route + marker))
print("Updated", path)
