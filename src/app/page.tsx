"use client";

import { useState, useEffect, useRef } from "react";
import { Send, Map as MapIcon, Settings, Sparkles, User, Bot, Loader2 } from "lucide-react";
import "./page.css";
import { SYSTEM_PROMPT } from "./constants";
import MapDashboard from "@/components/MapDashboard";

type Message = {
  role: "user" | "model";
  content: string;
};

export default function Home() {
  const [messages, setMessages] = useState<Message[]>([
    {
      role: "model",
      content: "Hello! I am your Hyperlocal Event AI. I can help you discover, plan, and optimize events. What kind of event are you planning?",
    },
  ]);
  const [input, setInput] = useState("");
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  const [geminiKey, setGeminiKey] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [mapLocation, setMapLocation] = useState("New York City"); // Default location
  const messagesEndRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const savedKey = localStorage.getItem("gemini_api_key");
    if (savedKey) setGeminiKey(savedKey);
    else setIsSettingsOpen(true);
  }, []);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  const saveSettings = () => {
    localStorage.setItem("gemini_api_key", geminiKey);
    setIsSettingsOpen(false);
  };

  const handleSend = async () => {
    if (!input.trim()) return;
    
    if (!geminiKey) {
      setIsSettingsOpen(true);
      return;
    }

    const newMessages = [...messages, { role: "user" as const, content: input }];
    setMessages(newMessages);
    setInput("");
    setIsLoading(true);

    // Fire off async location extraction so map pans immediately
    const extractLocation = async (text: string) => {
      try {
        const res = await fetch(
          `https://generativelanguage.googleapis.com/v1beta/models/gemini-flash-latest:generateContent?key=${geminiKey}`,
          {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              systemInstruction: {
                parts: [{ text: "Extract the location (city, venue, or address) from the user's prompt. If no location is mentioned, return NONE. Reply ONLY with the location and nothing else." }]
              },
              contents: [{ role: "user", parts: [{ text }] }]
            })
          }
        );
        const data = await res.json();
        const loc = data.candidates?.[0]?.content?.parts?.[0]?.text?.trim();
        if (loc && loc !== "NONE" && loc.length < 50) {
          setMapLocation(loc);
        }
      } catch (e) {
        console.error("Location extraction failed", e);
      }
    };
    extractLocation(input);

    try {
      const response = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/gemini-flash-latest:generateContent?key=${geminiKey}`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            systemInstruction: {
              parts: [{ text: SYSTEM_PROMPT }]
            },
            contents: newMessages.map(m => ({
              role: m.role,
              parts: [{ text: m.content }]
            }))
          })
        }
      );

      const data = await response.json();
      if (data.error) throw new Error(data.error.message);

      let reply = data.candidates?.[0]?.content?.parts?.[0]?.text || "I couldn't process that.";
      
      // Extract MAP_QUERY if it exists
      const mapQueryMatch = reply.match(/MAP_QUERY:\s*(.*)/i);
      if (mapQueryMatch && mapQueryMatch[1]) {
        setMapLocation(mapQueryMatch[1].trim());
        reply = reply.replace(mapQueryMatch[0], "").trim(); // Remove it from UI
      }

      setMessages((prev) => [...prev, { role: "model", content: reply }]);
    } catch (err: any) {
      setMessages((prev) => [...prev, { role: "model", content: `Error: ${err.message}` }]);
    } finally {
      setIsLoading(false);
    }
  };

  const formatMessage = (text: string) => {
    return text.split('\n').map((line, i) => {
      if (line.startsWith('## ')) return <h3 key={i} className="text-primary mt-4 mb-2 font-bold">{line.replace('## ', '')}</h3>;
      if (line.startsWith('# ')) return <h2 key={i} className="text-primary mt-4 mb-2 font-bold text-xl">{line.replace('# ', '')}</h2>;
      if (line.startsWith('- ')) return <li key={i} className="ml-6 mb-1">{line.replace('- ', '')}</li>;
      if (line.startsWith('**') && line.endsWith('**')) return <strong key={i} className="block mt-2">{line.replace(/\*\*/g, '')}</strong>;
      if (line.trim() === '---') return <hr key={i} className="my-4 border-white/10" />;
      if (line.trim() === '') return <br key={i} />;
      
      // Inline bold parsing
      const parts = line.split(/(\*\*.*?\*\*)/g);
      return (
        <p key={i} className="mb-2">
          {parts.map((part, j) => {
            if (part.startsWith('**') && part.endsWith('**')) {
              return <strong key={j}>{part.slice(2, -2)}</strong>;
            }
            return part;
          })}
        </p>
      );
    });
  };

  return (
    <main className="app-container">
      {/* Header */}
      <header className="app-header glass-panel">
        <div className="header-title">
          <Sparkles className="icon-primary" size={28} />
          <h1>Hyperlocal Event AI</h1>
        </div>
        <button className="btn-icon" onClick={() => setIsSettingsOpen(true)} title="Settings">
          <Settings size={20} />
        </button>
      </header>

      {/* Main Content */}
      <div className="app-content">
        {/* Chat Interface */}
        <section className="chat-section glass-panel">
          <div className="chat-messages">
            {messages.map((msg, idx) => (
              <div key={idx} className={`message-bubble ${msg.role === "user" ? "user-msg" : "model-msg"}`}>
                <div className="msg-icon">
                  {msg.role === "user" ? <User size={16} /> : <Bot size={16} />}
                </div>
                <div className="msg-content">
                  {formatMessage(msg.content)}
                </div>
              </div>
            ))}
            {isLoading && (
              <div className="message-bubble model-msg">
                <div className="msg-icon"><Bot size={16} /></div>
                <div className="msg-content flex items-center gap-2">
                  <Loader2 className="spinner" size={16} />
                  <p className="mb-0">Analyzing event requirements...</p>
                </div>
              </div>
            )}
            <div ref={messagesEndRef} />
          </div>
          
          <div className="chat-input-area">
            <input
              type="text"
              className="glass-input chat-input"
              placeholder="E.g., Plan a 50-person birthday party in New York under $5000..."
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && handleSend()}
              disabled={isLoading}
            />
            <button className="btn-primary send-btn" onClick={handleSend} disabled={isLoading}>
              <Send size={18} />
            </button>
          </div>
        </section>

        {/* Dashboard / Map */}
        <section className="dashboard-section glass-panel">
          <div className="dashboard-header">
            <MapIcon size={20} className="icon-primary" />
            <h2>Venue Explorer</h2>
            {mapLocation && <span style={{ marginLeft: "auto", fontSize: "0.875rem", color: "var(--text-muted)" }}>Showing: {mapLocation}</span>}
          </div>
          <div className="map-placeholder">
            <MapDashboard locationQuery={mapLocation} />
          </div>
        </section>
      </div>

      {/* Settings Modal */}
      {isSettingsOpen && (
        <div className="modal-overlay">
          <div className="modal-content glass-panel">
            <h2>Settings</h2>
            <div className="input-group">
              <label>Gemini API Key</label>
              <input 
                type="password" 
                className="glass-input" 
                value={geminiKey}
                onChange={(e) => setGeminiKey(e.target.value)}
                placeholder="AIzaSy..."
              />
              <small>Your key is stored locally in your browser and used to securely connect directly to Google's API.</small>
            </div>
            <button className="btn-primary" onClick={saveSettings}>Save & Close</button>
          </div>
        </div>
      )}
    </main>
  );
}
