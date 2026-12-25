import sys, shutil
path=sys.argv[1] if len(sys.argv)>1 else 'src/App.jsx'
s=open(path,encoding='utf-8').read().replace('\r\n','\n')
def rep(a,b,n=1):
    global s
    assert s.count(a)==n,(a,s.count(a))
    s=s.replace(a,b)
rep('from "socket.io-client";\n','from "socket.io-client";\nimport ChatRoom from "./ChatRoom";\n')
rep('  const [onlineCount, setOnlineCount] = useState(0);\n','''  const [onlineCount, setOnlineCount] = useState(0);
  const [socket, setSocket] = useState(null);
  const [chatOpen, setChatOpen] = useState(false);
''')
rep('    const handleOnlineCount','    setSocket(socket);\n\n    const handleOnlineCount')
rep('      socket.disconnect();\n','      socket.disconnect();\n      setSocket(null);\n')
rep('''        if (!response.ok || !data.success) {
          throw new Error("Session expired");''','''        if (response.status === 401 || response.status === 403) {
          throw new Error("Session expired");''')
rep('        setCurrentUser(data.user);\n      } catch','        if (data.success) setCurrentUser(data.user);\n      } catch')
rep('''        localStorage.removeItem("nexora_token");
        setToken("");
        setCurrentUser(null);
      }''','''        // Keep the session on network or server errors
        if (error.message !== "Session expired") return;
        localStorage.removeItem("nexora_token");
        setToken("");
        setCurrentUser(null);
      }''')
rep('      const payload = isRegister\n','''      if (isRegister) {
        const adultFrom = new Date(formData.dateOfBirth);
        adultFrom.setFullYear(adultFrom.getFullYear() + 18);
        if (adultFrom > new Date()) {
          throw new Error("You must be 18 or older to join.");
        }
      }

      const payload = isRegister
''')
rep('    setToken("");\n    setCurrentUser(null);\n    setAuthMode(null);','    setChatOpen(false);\n    setToken("");\n    setCurrentUser(null);\n    setAuthMode(null);')
rep('  // =====================================\n  // AUTH MODAL\n','''  const startChat = () =>
    currentUser ? setChatOpen(true) : openAuth("register");

  // =====================================
  // AUTH MODAL
''')
import re
s,n=re.subn(r'onClick=\{\(\) =>\s*openAuth\(currentUser \? "login" : "register"\)\s*\}','onClick={startChat}',s); assert n==3,n
rep('"Coming Soon"','"Find a stranger"')
rep('      {renderAuthModal()}\n','''      {renderAuthModal()}

      {chatOpen && currentUser && (
        <ChatRoom socket={socket} onClose={() => setChatOpen(false)} />
      )}
''')
shutil.copy(path,path+'.bak')
open(path,'w',encoding='utf-8').write(s)
print('Updated',path,'(backup: '+path+'.bak)')
