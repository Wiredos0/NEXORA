import sys, shutil

path = sys.argv[1] if len(sys.argv) > 1 else "src/ChatRoom.jsx"
s = open(path, encoding="utf-8").read().replace("\r\n", "\n")
old = "<button onClick={block}>Block</button>"
assert s.count(old) == 1 and "Add friend" not in s, "ChatRoom.jsx does not match"
new = '<button onClick={() => post("/api/friends/requests", { userId: stranger.id })}>Add friend</button>\n              ' + old
shutil.copy(path, path + ".bak")
open(path, "w", encoding="utf-8").write(s.replace(old, new))
print("Updated", path)
