import React, { useState, useEffect, useRef } from 'react';
import { LiveServerMessage } from "@google/genai";
import { connectLiveSession, LiveSessionCallbacks } from '../services/geminiService';
import { createPcmBlob, decodeAudioData, decodeBase64 } from '../services/audioUtils';

interface LiveInterfaceProps {
  isActive: boolean;
}

const LiveInterface: React.FC<LiveInterfaceProps> = ({ isActive }) => {
  const [isConnected, setIsConnected] = useState(false);
  const [status, setStatus] = useState<'disconnected' | 'connecting' | 'connected' | 'error'>('disconnected');
  const [volume, setVolume] = useState(0);
  const [audioQueueSize, setAudioQueueSize] = useState(0);
  const [isMicOn, setIsMicOn] = useState(true);

  // Refs for Audio State
  const audioContextRef = useRef<AudioContext | null>(null);
  const inputContextRef = useRef<AudioContext | null>(null);
  const nextStartTimeRef = useRef<number>(0);
  const sourcesRef = useRef<Set<AudioBufferSourceNode>>(new Set());
  const sessionRef = useRef<Promise<any> | null>(null);
  const isMicOnRef = useRef(true);
  
  // Canvas for visualizer
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const animationRef = useRef<number>();

  useEffect(() => {
    isMicOnRef.current = isMicOn;
  }, [isMicOn]);

  const cleanup = () => {
    // Stop all playing sources
    sourcesRef.current.forEach(source => {
      try { source.stop(); } catch(e) {}
    });
    sourcesRef.current.clear();

    // Close contexts
    if (audioContextRef.current) audioContextRef.current.close();
    if (inputContextRef.current) inputContextRef.current.close();
    
    // Reset state
    audioContextRef.current = null;
    inputContextRef.current = null;
    sessionRef.current = null;
    nextStartTimeRef.current = 0;
    
    setIsConnected(false);
    setStatus('disconnected');
    setVolume(0);
    setIsMicOn(true);
    if (animationRef.current) cancelAnimationFrame(animationRef.current);
  };

  useEffect(() => {
    return () => cleanup();
  }, []);

  useEffect(() => {
    // Simple visualizer
    if (!isConnected || !canvasRef.current) return;

    const canvas = canvasRef.current;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const draw = () => {
      if (!isConnected) return;
      
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      
      const centerX = canvas.width / 2;
      const centerY = canvas.height / 2;
      
      // Simulated visualization based on "volume" state
      const time = Date.now() / 1000;
      const baseRadius = 50;
      const pulse = Math.sin(time * 3) * 10; // Idle pulse
      
      // Draw glowing orb
      const gradient = ctx.createRadialGradient(centerX, centerY, 10, centerX, centerY, baseRadius + pulse + (volume * 50));
      gradient.addColorStop(0, '#ffffff');
      gradient.addColorStop(0.4, '#34d399'); // Emerald-400
      gradient.addColorStop(1, 'rgba(52, 211, 153, 0)');
      
      ctx.beginPath();
      ctx.arc(centerX, centerY, baseRadius + pulse + (volume * 20), 0, Math.PI * 2);
      ctx.fillStyle = gradient;
      ctx.fill();

      // Rings
      ctx.strokeStyle = 'rgba(52, 211, 153, 0.3)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(centerX, centerY, baseRadius + pulse + 20 + (volume * 10), 0, Math.PI * 2);
      ctx.stroke();

      animationRef.current = requestAnimationFrame(draw);
    };
    draw();

    return () => {
      if (animationRef.current) cancelAnimationFrame(animationRef.current);
    };
  }, [isConnected, volume]);

  const startSession = async () => {
    try {
      setStatus('connecting');
      
      // 1. Setup Audio Contexts
      audioContextRef.current = new (window.AudioContext || (window as any).webkitAudioContext)({ sampleRate: 24000 });
      inputContextRef.current = new (window.AudioContext || (window as any).webkitAudioContext)({ sampleRate: 16000 });
      
      const inputCtx = inputContextRef.current;
      
      // 2. Get Microphone Stream
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const source = inputCtx.createMediaStreamSource(stream);
      
      // 3. Setup Input Processing (ScriptProcessor as per guidelines)
      const scriptProcessor = inputCtx.createScriptProcessor(4096, 1, 1);
      scriptProcessor.onaudioprocess = (e) => {
        // Check mic state using ref to get current value inside closure
        if (!isMicOnRef.current) {
            setVolume(0);
            return;
        }

        const inputData = e.inputBuffer.getChannelData(0);
        const pcmBlob = createPcmBlob(inputData);
        
        // Send to Gemini
        if (sessionRef.current) {
           sessionRef.current.then(session => {
             session.sendRealtimeInput({ media: pcmBlob });
           }).catch(err => console.error("Send Input Error", err));
        }
        
        // Simple volume meter for visualization
        let sum = 0;
        for(let i=0; i<inputData.length; i++) sum += Math.abs(inputData[i]);
        setVolume(Math.min(1, sum / inputData.length * 5)); // Normalize roughly
      };
      
      source.connect(scriptProcessor);
      scriptProcessor.connect(inputCtx.destination);

      // 4. Define Callbacks
      const callbacks: LiveSessionCallbacks = {
        onOpen: () => {
          console.log("Live Session Opened");
          setIsConnected(true);
          setStatus('connected');
        },
        onMessage: async (message: LiveServerMessage) => {
          // Handle Audio Output
          const base64Audio = message.serverContent?.modelTurn?.parts?.[0]?.inlineData?.data;
          
          if (base64Audio) {
            const audioCtx = audioContextRef.current;
            if (!audioCtx) return;
            
            nextStartTimeRef.current = Math.max(nextStartTimeRef.current, audioCtx.currentTime);
            
            const audioBuffer = await decodeAudioData(
              decodeBase64(base64Audio),
              audioCtx,
              24000,
              1
            );
            
            const source = audioCtx.createBufferSource();
            source.buffer = audioBuffer;
            source.connect(audioCtx.destination);
            
            source.addEventListener('ended', () => {
              sourcesRef.current.delete(source);
              setAudioQueueSize(prev => Math.max(0, prev - 1));
            });
            
            source.start(nextStartTimeRef.current);
            setAudioQueueSize(prev => prev + 1);
            sourcesRef.current.add(source);
            nextStartTimeRef.current += audioBuffer.duration;
          }
          
          // Handle Interruption
          if (message.serverContent?.interrupted) {
            console.log("Model interrupted");
            sourcesRef.current.forEach(s => s.stop());
            sourcesRef.current.clear();
            nextStartTimeRef.current = 0;
            setAudioQueueSize(0);
          }
        },
        onError: (e) => {
          console.error("Live API Error", e);
          setStatus('error');
          cleanup();
        },
        onClose: () => {
          console.log("Live Session Closed");
          cleanup();
        }
      };

      // 5. Connect
      sessionRef.current = connectLiveSession(callbacks);
      
    } catch (error) {
      console.error("Failed to start live session", error);
      setStatus('error');
      cleanup();
    }
  };

  if (!isActive) return null;

  return (
    <div className="flex flex-col items-center justify-center h-full bg-gray-950 relative overflow-hidden max-w-5xl mx-auto w-full rounded-none md:rounded-2xl shadow-2xl border border-gray-800">
      
      {/* Status Indicator */}
      <div className="absolute top-6 left-6 flex items-center gap-2 bg-gray-900/80 px-4 py-2 rounded-full backdrop-blur-sm border border-gray-800 z-10">
        <div className={`w-3 h-3 rounded-full ${
          status === 'connected' ? 'bg-emerald-500 animate-pulse' : 
          status === 'connecting' ? 'bg-yellow-500 animate-bounce' :
          status === 'error' ? 'bg-red-500' : 'bg-gray-500'
        }`}></div>
        <span className="text-sm font-medium text-gray-300 uppercase tracking-wider">
          {status === 'connected' ? 'Live Connected' : status}
        </span>
      </div>

      {/* Main Visualization Area */}
      <div className="relative w-full h-full flex flex-col items-center justify-center">
        {status === 'disconnected' || status === 'error' ? (
          <div className="text-center space-y-6 z-10">
             <div className="w-24 h-24 bg-gray-800 rounded-3xl flex items-center justify-center mx-auto mb-6 shadow-xl shadow-black/50 border border-gray-700 transform rotate-12 hover:rotate-0 transition-transform duration-500">
                <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor" className="w-12 h-12 text-emerald-500">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M12 18.75a6 6 0 0 0 6-6v-1.5m-6 7.5a6 6 0 0 1-6-6v-1.5m6 7.5v3.75m-3.75 0h7.5M12 15.75a3 3 0 0 1-3-3V4.5a3 3 0 1 1 6 0v8.25a3 3 0 0 1-3 3Z" />
                </svg>
             </div>
             <h2 className="text-3xl font-bold text-white tracking-tight">Gemini Live</h2>
             <p className="text-gray-400 max-w-md px-4">
               Experience real-time, low-latency voice conversations powered by Gemini 2.5.
             </p>
             <button 
               onClick={startSession}
               className="px-8 py-4 bg-emerald-600 hover:bg-emerald-500 text-white rounded-2xl font-semibold text-lg shadow-lg shadow-emerald-900/30 transition-all hover:scale-105 active:scale-95"
             >
               Start Conversation
             </button>
          </div>
        ) : (
          <>
            <canvas 
              ref={canvasRef} 
              width={800} 
              height={600} 
              className="absolute inset-0 w-full h-full"
            />
            
            <div className="absolute bottom-10 z-20 flex flex-col items-center gap-4">
              {audioQueueSize > 0 && (
                <span className="text-xs text-emerald-400 font-mono animate-pulse">
                  Nexus is speaking...
                </span>
              )}
              
              <div className="flex items-center gap-4">
                {/* Mic Toggle Button */}
                <button
                  onClick={() => setIsMicOn(!isMicOn)}
                  className={`p-4 rounded-full transition-all hover:scale-110 border ${
                    isMicOn 
                      ? 'bg-gray-800 text-white border-gray-600 hover:bg-gray-700' 
                      : 'bg-red-500/20 text-red-400 border-red-500/50 hover:bg-red-500/40'
                  }`}
                  title={isMicOn ? "Mute Microphone" : "Unmute Microphone"}
                >
                  {isMicOn ? (
                    <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor" className="w-8 h-8">
                      <path strokeLinecap="round" strokeLinejoin="round" d="M12 18.75a6 6 0 0 0 6-6v-1.5m-6 7.5a6 6 0 0 1-6-6v-1.5m6 7.5v3.75m-3.75 0h7.5M12 15.75a3 3 0 0 1-3-3V4.5a3 3 0 1 1 6 0v8.25a3 3 0 0 1-3 3Z" />
                    </svg>
                  ) : (
                    <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor" className="w-8 h-8">
                      <path strokeLinecap="round" strokeLinejoin="round" d="M12 18.75a6 6 0 0 0 6-6v-1.5m-6 7.5a6 6 0 0 1-6-6v-1.5m6 7.5v3.75m-3.75 0h7.5M12 15.75a3 3 0 0 1-3-3V4.5a3 3 0 1 1 6 0v8.25a3 3 0 0 1-3 3Z" />
                      <path strokeLinecap="round" strokeLinejoin="round" d="M3 3l18 18" />
                    </svg>
                  )}
                </button>

                {/* End Session Button */}
                <button 
                  onClick={cleanup}
                  className="p-4 bg-red-500 hover:bg-red-600 text-white border border-red-400 rounded-full transition-all hover:scale-110 shadow-lg shadow-red-900/40"
                  title="End Session"
                >
                  <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor" className="w-8 h-8">
                    <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
                  </svg>
                </button>
              </div>
            </div>
          </>
        )}
      </div>
    </div>
  );
};

export default LiveInterface;