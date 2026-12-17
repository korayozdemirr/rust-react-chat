import { useEffect, useRef, useState } from "react";
import { Send, Users, Wifi, WifiOff, Terminal } from "lucide-react";

const WS_URL = import.meta.env.VITE_WS_URL || "ws://localhost:8080/ws";

export default function App() {
  const [username, setUsername] = useState("");
  const [joined, setJoined] = useState(false);
  const [status, setStatus] = useState("disconnected");
  const [onlineCount, setOnlineCount] = useState(0);
  const [messages, setMessages] = useState([]);
  const [draft, setDraft] = useState("");

  const wsRef = useRef(null);
  const bottomRef = useRef(null);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  useEffect(() => {
    if (!joined) return;

    let socket;
    let reconnectTimer;
    let unmounted = false;

    const connect = () => {
      setStatus("connecting");
      socket = new WebSocket(WS_URL);
      wsRef.current = socket;

      socket.onopen = () => {
        setStatus("connected");
        socket.send(
          JSON.stringify({
            kind: "join",
            username,
          })
        );
      };

      socket.onmessage = (event) => {
        try {
          const payload = JSON.parse(event.data);
          if (typeof payload.online_count === "number") {
            setOnlineCount(payload.online_count);
          }
          setMessages((prev) => [...prev, payload]);
        } catch {
          // Ignore malformed payloads
        }
      };

      socket.onclose = () => {
        setStatus("disconnected");
        if (!unmounted) {
          reconnectTimer = setTimeout(connect, 2000);
        }
      };
    };

    connect();

    return () => {
      unmounted = true;
      clearTimeout(reconnectTimer);
      socket?.close();
    };
  }, [joined, username]);

  const handleJoin = (e) => {
    e.preventDefault();
    if (!username.trim()) return;
    setJoined(true);
  };

  const handleSend = (e) => {
    e.preventDefault();
    const text = draft.trim();
    if (!text || wsRef.current?.readyState !== WebSocket.OPEN) return;

    wsRef.current.send(
      JSON.stringify({
        kind: "chat",
        username,
        text,
      })
    );
    setDraft("");
  };

  const formatTime = (ts) => {
    if (!ts) return "";
    return new Date(ts * 1000).toLocaleTimeString([], {
      hour: "2-digit",
      minute: "2-digit",
    });
  };

  if (!joined) {
    return (
      <div className="min-h-screen flex items-center justify-center p-4 bg-[#0a0e17]">
        <form
          onSubmit={handleJoin}
          className="w-full max-w-md rounded-2xl bg-[#111827]/90 border border-white/10 p-8 shadow-2xl space-y-5"
        >
          <div className="flex items-center gap-3">
            <div className="p-2.5 rounded-xl bg-[#4d8eff]/15 text-[#adc6ff]">
              <Terminal className="w-5 h-5" />
            </div>
            <div>
              <h1 className="text-xl font-bold text-white">RustPulse Chat</h1>
              <p className="text-xs text-slate-400">
                Axum WebSocket + React 19 Real-Time Room
              </p>
            </div>
          </div>

          <div className="space-y-2">
            <label
              htmlFor="username"
              className="block text-xs font-mono text-slate-300"
            >
              Choose a handle
            </label>
            <input
              id="username"
              type="text"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              placeholder="e.g. koray"
              maxLength={24}
              className="w-full px-4 py-3 rounded-xl bg-[#0a0e17] border border-white/10 text-white placeholder:text-slate-500 focus:outline-none focus:border-[#adc6ff]"
            />
          </div>

          <button
            type="submit"
            className="w-full py-3 rounded-xl bg-gradient-to-r from-[#4d8eff] to-[#6366f1] text-white font-semibold hover:opacity-95 transition"
          >
            Join Room
          </button>
        </form>
      </div>
    );
  }

  return (
    <div className="min-h-screen flex flex-col max-w-4xl mx-auto p-4 sm:p-6">
      {/* Header */}
      <header className="flex items-center justify-between px-5 py-4 rounded-t-2xl bg-[#111827]/90 border border-white/10">
        <div className="flex items-center gap-3">
          <Terminal className="w-5 h-5 text-[#adc6ff]" />
          <div>
            <h1 className="font-semibold text-white">RustPulse Chat</h1>
            <p className="text-xs font-mono text-slate-400">@{username}</p>
          </div>
        </div>

        <div className="flex items-center gap-3 text-xs font-mono">
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#0a0e17] border border-white/10 text-slate-300">
            <Users className="w-3.5 h-3.5 text-[#adc6ff]" />
            {onlineCount} online
          </span>

          <span
            className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full border ${
              status === "connected"
                ? "bg-emerald-500/10 text-emerald-400 border-emerald-500/30"
                : "bg-amber-500/10 text-amber-400 border-amber-500/30"
            }`}
          >
            {status === "connected" ? (
              <Wifi className="w-3.5 h-3.5" />
            ) : (
              <WifiOff className="w-3.5 h-3.5" />
            )}
            {status}
          </span>
        </div>
      </header>

      {/* Message Feed */}
      <main className="flex-1 overflow-y-auto p-5 space-y-3 bg-[#0d121d] border-x border-white/10 min-h-[420px] max-h-[65vh]">
        {messages.map((msg, idx) => {
          const isSystem = msg.kind !== "chat";
          const isSelf = msg.username === username && msg.kind === "chat";

          if (isSystem) {
            return (
              <div
                key={`${msg.timestamp}-${idx}`}
                className="text-center text-xs font-mono text-slate-500 py-1"
              >
                {msg.text}
              </div>
            );
          }

          return (
            <div
              key={`${msg.timestamp}-${idx}`}
              className={`flex flex-col ${isSelf ? "items-end" : "items-start"}`}
            >
              <div
                className={`max-w-[78%] rounded-2xl px-4 py-2.5 border ${
                  isSelf
                    ? "bg-[#4d8eff]/20 border-[#4d8eff]/40 text-white"
                    : "bg-[#111827] border-white/10 text-slate-200"
                }`}
              >
                <div className="flex items-center gap-2 mb-1 text-[11px] font-mono text-slate-400">
                  <span className={isSelf ? "text-[#adc6ff]" : "text-emerald-400"}>
                    @{msg.username}
                  </span>
                  <span>•</span>
                  <span>{formatTime(msg.timestamp)}</span>
                </div>
                <p className="text-sm leading-relaxed break-words">{msg.text}</p>
              </div>
            </div>
          );
        })}
        <div ref={bottomRef} />
      </main>

      {/* Message Input */}
      <form
        onSubmit={handleSend}
        className="flex items-center gap-3 p-4 rounded-b-2xl bg-[#111827]/90 border border-white/10"
      >
        <input
          type="text"
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          placeholder="Type a message..."
          className="flex-1 px-4 py-3 rounded-xl bg-[#0a0e17] border border-white/10 text-white placeholder:text-slate-500 focus:outline-none focus:border-[#adc6ff]"
        />
        <button
          type="submit"
          disabled={status !== "connected" || !draft.trim()}
          className="inline-flex items-center gap-2 px-5 py-3 rounded-xl bg-gradient-to-r from-[#4d8eff] to-[#6366f1] text-white font-semibold disabled:opacity-40 transition"
        >
          <span>Send</span>
          <Send className="w-4 h-4" />
        </button>
      </form>
    </div>
  );
}
