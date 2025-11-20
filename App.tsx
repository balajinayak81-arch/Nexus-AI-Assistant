import React, { useState, useEffect } from 'react';
import { AppMode, ChatSession } from './types';
import ChatInterface from './components/ChatInterface';
import LiveInterface from './components/LiveInterface';
import { PERSONAS } from './constants';

const STORAGE_KEY = 'nexus_chat_sessions_v1';

const App: React.FC = () => {
  const [mode, setMode] = useState<AppMode>(AppMode.CHAT);
  const [sessions, setSessions] = useState<ChatSession[]>(() => {
    try {
      const stored = localStorage.getItem(STORAGE_KEY);
      return stored ? JSON.parse(stored) : [];
    } catch (e) {
      console.error("Failed to load sessions", e);
      return [];
    }
  });
  const [activeSessionId, setActiveSessionId] = useState<string>('');

  // Initialize default session if none exists
  useEffect(() => {
    if (sessions.length === 0) {
      createNewChat();
    } else if (!activeSessionId) {
      // If we have sessions but no active ID (e.g. fresh load), set to first (most recent)
      setActiveSessionId(sessions[0].id);
    }
  }, [sessions.length]); // Only check length to avoid loop

  // Persist to LocalStorage
  useEffect(() => {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(sessions));
  }, [sessions]);

  const createNewChat = () => {
    const newSession: ChatSession = {
      id: Date.now().toString() + Math.random().toString(36).substr(2, 9),
      title: 'New Chat',
      messages: [
        {
          id: 'init',
          role: 'model',
          content: "Hello! I'm Nexus. How can I help you today?",
          timestamp: Date.now()
        }
      ],
      createdAt: Date.now(),
      personaId: 'default'
    };
    setSessions(prev => [newSession, ...prev]);
    setActiveSessionId(newSession.id);
    if (mode !== AppMode.CHAT) setMode(AppMode.CHAT);
  };

  const updateSession = (updatedSession: ChatSession) => {
    setSessions(prev => prev.map(s => s.id === updatedSession.id ? updatedSession : s));
  };

  const deleteSession = (e: React.MouseEvent, id: string) => {
    e.stopPropagation();
    const newSessions = sessions.filter(s => s.id !== id);
    setSessions(newSessions);
    if (activeSessionId === id) {
      if (newSessions.length > 0) {
        setActiveSessionId(newSessions[0].id);
      } else {
        // Create new will be triggered by effect
        setActiveSessionId(''); 
      }
    }
  };

  const activeSession = sessions.find(s => s.id === activeSessionId) || sessions[0];

  return (
    <div className="h-screen w-screen bg-black text-gray-200 flex flex-col md:flex-row overflow-hidden">
      
      {/* Sidebar Navigation */}
      <aside className="w-full md:w-64 bg-gray-950 border-r border-gray-900 flex flex-col shrink-0 z-20">
        <div className="p-6">
          <h1 className="text-2xl font-bold bg-gradient-to-r from-indigo-400 to-emerald-400 bg-clip-text text-transparent">
            Nexus AI
          </h1>
          <p className="text-xs text-gray-500 mt-1">Powered by Gemini 2.5</p>
        </div>
        
        <nav className="flex-1 px-3 space-y-2 overflow-y-auto scrollbar-hide">
          <div className="space-y-2">
             <button
              onClick={() => setMode(AppMode.CHAT)}
              className={`w-full flex items-center gap-3 px-4 py-3 rounded-xl transition-all duration-200 ${
                mode === AppMode.CHAT 
                  ? 'bg-gray-900 text-white shadow-inner shadow-black/50 border border-gray-800' 
                  : 'text-gray-500 hover:bg-gray-900/50 hover:text-gray-300'
              }`}
            >
              <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor" className="w-5 h-5">
                <path strokeLinecap="round" strokeLinejoin="round" d="M20.25 8.511c.884.284 1.5 1.128 1.5 2.097v4.286c0 1.136-.847 2.1-1.98 2.193-.34.027-.68.052-1.02.072v3.091l-3-3c-1.354 0-2.694-.055-4.02-.163a2.115 2.115 0 0 1-.825-.242m9.345-8.334a2.126 2.126 0 0 0-.476-.095 48.64 48.64 0 0 0-8.048 0c-1.131.094-1.976 1.057-1.976 2.192v4.286c0 .837.46 1.58 1.155 1.951m9.345-8.334V6.637c0-1.621-1.152-3.026-2.76-3.235A48.455 48.455 0 0 0 11.25 3c-2.115 0-4.198.137-6.24.402-1.608.209-2.76 1.614-2.76 3.235v6.226c0 1.621 1.152 3.026 2.76 3.235.577.075 1.157.14 1.74.194V21l4.155-4.155" />
              </svg>
              <span className="font-medium">Chat</span>
            </button>
            
            {/* Chat History List */}
            {mode === AppMode.CHAT && (
              <div className="pl-2 pr-1 py-2 space-y-1 animate-in fade-in duration-300">
                <button 
                  onClick={createNewChat}
                  className="w-full flex items-center gap-2 text-xs text-indigo-400 hover:text-indigo-300 font-semibold px-4 py-2 hover:bg-indigo-900/20 rounded-lg transition-colors mb-2"
                >
                  <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor" className="w-4 h-4">
                    <path strokeLinecap="round" strokeLinejoin="round" d="M12 4.5v15m7.5-7.5h-15" />
                  </svg>
                  New Conversation
                </button>
                
                <div className="max-h-[40vh] overflow-y-auto space-y-1 custom-scrollbar">
                  {sessions.map(session => (
                    <div 
                      key={session.id}
                      onClick={() => setActiveSessionId(session.id)}
                      className={`group flex items-center justify-between w-full px-3 py-2.5 rounded-lg text-sm transition-all cursor-pointer border border-transparent ${
                        activeSessionId === session.id 
                          ? 'bg-gray-800 text-white border-gray-700 shadow-sm' 
                          : 'text-gray-400 hover:bg-gray-900 hover:text-gray-200'
                      }`}
                    >
                      <span className="truncate max-w-[140px]">{session.title}</span>
                      {sessions.length > 1 && (
                        <button
                          onClick={(e) => deleteSession(e, session.id)}
                          className="opacity-0 group-hover:opacity-100 p-1 text-gray-500 hover:text-red-400 transition-opacity"
                          title="Delete Chat"
                        >
                          <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor" className="w-3 h-3">
                            <path strokeLinecap="round" strokeLinejoin="round" d="m14.74 9-.346 9m-4.788 0L9.26 9m9.968-3.21c.342.052.682.107 1.022.166m-1.022-.165L18.16 19.673a2.25 2.25 0 0 1-2.244 2.077H8.084a2.25 2.25 0 0 1-2.244-2.077L4.772 5.79m14.456 0a48.108 48.108 0 0 0-3.478-.397m-12 .562c.34-.059.68-.114 1.022-.165m0 0a48.11 48.11 0 0 1 3.478-.397m7.5 0v-.916c0-1.18-.91-2.164-2.09-2.201a51.964 51.964 0 0 0-3.32 0c-1.18.037-2.09 1.022-2.09 2.201v.916m7.5 0a48.667 48.667 0 0 0-7.5 0" />
                          </svg>
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>

          <button
            onClick={() => setMode(AppMode.LIVE)}
            className={`w-full flex items-center gap-3 px-4 py-3 rounded-xl transition-all duration-200 ${
              mode === AppMode.LIVE
                ? 'bg-emerald-950/30 text-emerald-400 shadow-inner shadow-black/50 border border-emerald-900/50' 
                : 'text-gray-500 hover:bg-gray-900/50 hover:text-gray-300'
            }`}
          >
            <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor" className="w-5 h-5">
              <path strokeLinecap="round" strokeLinejoin="round" d="M12 18.75a6 6 0 0 0 6-6v-1.5m-6 7.5a6 6 0 0 1-6-6v-1.5m6 7.5v3.75m-3.75 0h7.5M12 15.75a3 3 0 0 1-3-3V4.5a3 3 0 1 1 6 0v8.25a3 3 0 0 1-3 3Z" />
            </svg>
            <span className="font-medium">Live Mode</span>
            <span className="ml-auto text-[10px] bg-emerald-900 text-emerald-300 px-1.5 py-0.5 rounded font-bold">BETA</span>
          </button>
        </nav>
        
        <div className="p-6 mt-auto">
           <div className="text-[10px] text-gray-600 text-center">
             API Key Loaded from ENV
           </div>
        </div>
      </aside>

      {/* Main Content Area */}
      <main className="flex-1 relative bg-black overflow-hidden flex flex-col md:p-4 md:pr-6">
        <div className="flex-1 relative">
          {/* Background Accents */}
          <div className="absolute top-[-10%] right-[-10%] w-[500px] h-[500px] bg-indigo-900/20 rounded-full blur-[128px] pointer-events-none"></div>
          <div className="absolute bottom-[-10%] left-[-10%] w-[500px] h-[500px] bg-emerald-900/20 rounded-full blur-[128px] pointer-events-none"></div>
          
          {/* Active Interface */}
          {activeSession && (
            <ChatInterface 
              isActive={mode === AppMode.CHAT} 
              currentSession={activeSession}
              onUpdateSession={updateSession}
              onNewChat={createNewChat}
            />
          )}
          <LiveInterface isActive={mode === AppMode.LIVE} />
        </div>
      </main>
    </div>
  );
};

export default App;