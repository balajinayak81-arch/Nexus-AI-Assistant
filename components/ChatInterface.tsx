import React, { useState, useRef, useEffect } from 'react';
import { ChatMessage, ChatSession } from '../types';
import { MODELS, PERSONAS } from '../constants';
import MarkdownRenderer from './MarkdownRenderer';
import { generateChatResponseStream } from '../services/geminiService';

interface ChatInterfaceProps {
  isActive: boolean;
  currentSession: ChatSession;
  onUpdateSession: (session: ChatSession) => void;
  onNewChat: () => void;
}

const MAX_CHARS = 2000;

const ChatInterface: React.FC<ChatInterfaceProps> = ({ isActive, currentSession, onUpdateSession, onNewChat }) => {
  const [messages, setMessages] = useState<ChatMessage[]>(currentSession.messages);
  const [input, setInput] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [selectedImage, setSelectedImage] = useState<string | null>(null);
  
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Sync with parent session changes (e.g. clicking sidebar)
  useEffect(() => {
    setMessages(currentSession.messages);
    setInput('');
    setSelectedImage(null);
    setIsLoading(false);
  }, [currentSession.id, currentSession.messages]);

  // Scroll to bottom
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  const handleImageUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      const reader = new FileReader();
      reader.onloadend = () => {
        setSelectedImage(reader.result as string);
      };
      reader.readAsDataURL(file);
    }
  };

  const handleInputChange = (e: React.ChangeEvent<HTMLTextAreaElement>) => {
    const newValue = e.target.value;
    if (newValue.length <= MAX_CHARS) {
      setInput(newValue);
    }
  };

  const handlePersonaChange = (newPersonaId: string) => {
    onUpdateSession({
      ...currentSession,
      personaId: newPersonaId
    });
  };

  const handleSend = async () => {
    if ((!input.trim() && !selectedImage) || isLoading) return;

    const userMsgId = Date.now().toString();
    const userMessage: ChatMessage = {
      id: userMsgId,
      role: 'user',
      content: input,
      timestamp: Date.now(),
      image: selectedImage || undefined
    };

    // Optimistic update
    const newMessages = [...messages, userMessage];
    setMessages(newMessages);
    setInput('');
    setSelectedImage(null);
    setIsLoading(true);

    // Prepare bot message placeholder
    const botMsgId = (Date.now() + 1).toString();
    const botMessage: ChatMessage = {
      id: botMsgId,
      role: 'model',
      content: '',
      timestamp: Date.now()
    };
    
    // Update local state with empty bot message
    setMessages(prev => [...prev, botMessage]);

    try {
      // Determine System Instruction based on Persona
      const currentPersona = PERSONAS.find(p => p.id === (currentSession.personaId || 'default')) || PERSONAS[0];

      // Call Service (Stateless - passing full history)
      const responseStream = await generateChatResponseStream(
        newMessages, 
        userMessage.content, 
        currentPersona.systemInstruction,
        userMessage.image
      );

      let fullText = '';
      if (responseStream) {
        for await (const chunk of responseStream) {
          const text = chunk.text;
          if (text) {
            fullText += text;
            setMessages(prev => prev.map(msg => 
              msg.id === botMsgId ? { ...msg, content: fullText } : msg
            ));
          }
        }
      }

      // Final update to parent session
      const finalBotMessage = { ...botMessage, content: fullText };
      const finalMessages = [...newMessages, finalBotMessage];
      
      // Auto-title generation for new chats
      let newTitle = currentSession.title;
      if (currentSession.title === 'New Chat' && newMessages.length > 1) {
         newTitle = userMessage.content.slice(0, 30) + (userMessage.content.length > 30 ? '...' : '');
      }

      onUpdateSession({
        ...currentSession,
        messages: finalMessages,
        title: newTitle
      });

    } catch (error) {
      console.error("Chat Error:", error);
      setMessages(prev => prev.map(msg => 
        msg.id === botMsgId ? { ...msg, content: "I encountered an error processing your request.", isError: true } : msg
      ));
      // Still save the error state so user sees it
      onUpdateSession({
        ...currentSession,
        messages: [...newMessages, { ...botMessage, content: "Error: Could not generate response.", isError: true }]
      });
    } finally {
      setIsLoading(false);
    }
  };

  if (!isActive) return null;

  return (
    <div className="flex flex-col h-full bg-gray-950 text-gray-100 max-w-5xl mx-auto w-full shadow-2xl rounded-none md:rounded-2xl overflow-hidden border border-gray-800">
      {/* Header */}
      <div className="bg-gray-900 p-4 border-b border-gray-800 flex justify-between items-center">
        <div className="flex items-center gap-2 overflow-hidden flex-1 mr-2">
          <div className="w-3 h-3 rounded-full bg-emerald-500 animate-pulse shrink-0"></div>
          <h2 className="font-semibold text-lg truncate">{currentSession.title}</h2>
        </div>
        <div className="flex items-center gap-3">
           <div className="relative">
              <select
                value={currentSession.personaId || 'default'}
                onChange={(e) => handlePersonaChange(e.target.value)}
                className="bg-gray-800 text-xs text-gray-400 border border-gray-700 rounded-lg py-1.5 px-2.5 focus:outline-none focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500 appearance-none pr-8 cursor-pointer hover:bg-gray-700 transition-colors"
                title="Select AI Persona"
              >
                {PERSONAS.map(p => (
                  <option key={p.id} value={p.id}>{p.name}</option>
                ))}
              </select>
              <div className="pointer-events-none absolute inset-y-0 right-0 flex items-center px-2 text-gray-400">
                <svg className="fill-current h-3 w-3" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 20 20"><path d="M9.293 12.95l.707.707L15.657 8l-1.414-1.414L10 10.828 5.757 6.586 4.343 8z"/></svg>
              </div>
           </div>

          <button onClick={onNewChat} className="text-gray-400 hover:text-white bg-gray-800 hover:bg-gray-700 p-1.5 rounded-lg transition-colors" title="New Chat">
             <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor" className="w-5 h-5">
              <path strokeLinecap="round" strokeLinejoin="round" d="M12 4.5v15m7.5-7.5h-15" />
            </svg>
          </button>
        </div>
      </div>

      {/* Messages Area */}
      <div className="flex-1 overflow-y-auto p-4 space-y-6 bg-[#0B0F17]">
        {messages.map((msg) => (
          <div key={msg.id} className={`flex ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}>
            <div className={`max-w-[85%] md:max-w-[75%] ${msg.role === 'user' ? 'order-last' : ''}`}>
               {/* Avatar */}
              <div className={`flex items-end gap-2 ${msg.role === 'user' ? 'flex-row-reverse' : 'flex-row'}`}>
                <div className={`w-8 h-8 rounded-full flex items-center justify-center text-xs font-bold flex-shrink-0 
                  ${msg.role === 'user' ? 'bg-indigo-600 text-white' : 'bg-emerald-600 text-white'}`}>
                  {msg.role === 'user' ? 'U' : 'AI'}
                </div>
                
                <div className={`p-4 rounded-2xl shadow-md overflow-hidden ${
                  msg.role === 'user' 
                    ? 'bg-indigo-600 text-white rounded-br-none' 
                    : 'bg-gray-800 text-gray-100 rounded-bl-none border border-gray-700'
                }`}>
                  {msg.image && (
                    <img src={msg.image} alt="User upload" className="max-w-full h-auto rounded-lg mb-3 border border-white/20" />
                  )}
                  <div className="prose prose-invert prose-sm max-w-none break-words">
                    {msg.role === 'user' ? (
                      <p className="whitespace-pre-wrap">{msg.content}</p>
                    ) : (
                      <MarkdownRenderer content={msg.content} />
                    )}
                  </div>
                  {msg.isError && <p className="text-red-300 text-xs mt-2">Failed to send message</p>}
                </div>
              </div>
            </div>
          </div>
        ))}
        <div ref={messagesEndRef} />
      </div>

      {/* Input Area */}
      <div className="p-4 bg-gray-900 border-t border-gray-800">
        {selectedImage && (
           <div className="mb-2 flex items-center gap-2 bg-gray-800 p-2 rounded-lg w-fit animate-in fade-in slide-in-from-bottom-2">
              <div className="w-8 h-8 rounded overflow-hidden">
                <img src={selectedImage} className="w-full h-full object-cover" alt="preview" />
              </div>
              <span className="text-xs text-gray-400">Image attached</span>
              <button onClick={() => setSelectedImage(null)} className="text-red-400 hover:text-red-300 text-xs ml-2 bg-gray-700 rounded-full p-0.5">
                <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 20 20" fill="currentColor" className="w-3 h-3">
                  <path d="M6.28 5.22a.75.75 0 00-1.06 1.06L8.94 10l-3.72 3.72a.75.75 0 101.06 1.06L10 11.06l3.72 3.72a.75.75 0 101.06-1.06L11.06 10l3.72-3.72a.75.75 0 00-1.06-1.06L10 8.94 6.28 5.22z" />
                </svg>
              </button>
           </div>
        )}
        <div className="relative flex items-end gap-2">
          <button 
            onClick={() => fileInputRef.current?.click()}
            className="p-3 text-gray-400 hover:text-white bg-gray-800 hover:bg-gray-700 rounded-xl transition-colors"
            title="Upload Image"
          >
            <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor" className="w-6 h-6">
              <path strokeLinecap="round" strokeLinejoin="round" d="m2.25 15.75 5.159-5.159a2.25 2.25 0 0 1 3.182 0l5.159 5.159m-1.5-1.5 1.409-1.409a2.25 2.25 0 0 1 3.182 0l2.909 2.909m-18 3.75h16.5a1.5 1.5 0 0 0 1.5-1.5V6a1.5 1.5 0 0 0-1.5-1.5H3.75A1.5 1.5 0 0 0 2.25 6v12a1.5 1.5 0 0 0 1.5 1.5Zm10.5-11.25h.008v.008h-.008V8.25Zm.375 0a.375.375 0 1 1-.75 0 .375.375 0 0 1 .75 0Z" />
            </svg>
          </button>
          <input 
            type="file" 
            ref={fileInputRef} 
            className="hidden" 
            accept="image/*" 
            onChange={handleImageUpload}
          />
          
          <div className="relative flex-1">
            <textarea
              value={input}
              onChange={handleInputChange}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.shiftKey) {
                  e.preventDefault();
                  handleSend();
                }
              }}
              maxLength={MAX_CHARS}
              placeholder="Type a message..."
              className="w-full bg-gray-800 text-white placeholder-gray-500 border-0 rounded-xl p-3 pr-16 focus:ring-2 focus:ring-indigo-500 resize-none h-12 max-h-32 min-h-[3rem] overflow-y-auto"
              rows={1}
            />
            <div className={`absolute bottom-2 right-2 text-[10px] pointer-events-none px-1 rounded transition-colors ${
              input.length >= MAX_CHARS ? 'text-red-400 font-bold' : 'text-gray-500'
            }`}>
              {input.length}/{MAX_CHARS}
            </div>
          </div>
          
          <button 
            onClick={handleSend}
            disabled={isLoading || (!input.trim() && !selectedImage)}
            className={`p-3 rounded-xl transition-all duration-200 ${
              isLoading || (!input.trim() && !selectedImage)
                ? 'bg-gray-800 text-gray-600 cursor-not-allowed' 
                : 'bg-indigo-600 text-white hover:bg-indigo-500 shadow-lg shadow-indigo-900/20'
            }`}
          >
            {isLoading ? (
              <div className="w-6 h-6 border-2 border-white/30 border-t-white rounded-full animate-spin"></div>
            ) : (
              <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor" className="w-6 h-6">
                <path strokeLinecap="round" strokeLinejoin="round" d="M6 12 3.269 3.126A59.768 59.768 0 0 1 21.485 12 59.77 59.77 0 0 1 3.27 20.876L5.999 12Zm0 0h7.5" />
              </svg>
            )}
          </button>
        </div>
      </div>
    </div>
  );
};

export default ChatInterface;