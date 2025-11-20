import { GoogleGenAI, LiveServerMessage, Modality } from "@google/genai";
import { GEMINI_API_KEY, MODELS, SYSTEM_INSTRUCTION } from "../constants";
import { ChatMessage } from "../types";

// Initialize client
const ai = new GoogleGenAI({ apiKey: GEMINI_API_KEY });

// --- Chat Interface ---

// Stateless chat generator that constructs history for every request.
// This allows us to easily manage state in localStorage and support multimodal history 
// without relying on the opaque 'Chat' object state.
export const generateChatResponseStream = async (
  history: ChatMessage[],
  newMessageContent: string,
  systemInstruction: string,
  imageBase64?: string
) => {
  // Filter out empty messages or errors to ensure clean context
  const validHistory = history.filter(msg => !msg.isError && msg.role !== 'system');
  
  // We need to remove the *latest* user message from "history" array because 
  // in this stateless flow, the 'contents' parameter of generateContentStream
  // should contain the *current* turn, while previous turns are implicitly not supported
  // by generateContentStream unless we format them into a single prompt or use 'Chat'.
  
  // WAIT: ai.models.generateContent does NOT take a history parameter.
  // It only takes 'contents'. 
  // To simulate chat with generateContent, we must pass ALL messages in the 'contents' array.
  // The 'contents' parameter can be a single string OR an array of Content objects.
  
  const contents = validHistory.map(msg => {
     const parts: any[] = [];
     if (msg.image) {
         const base64Data = msg.image.split(',')[1];
         const mimeType = msg.image.split(';')[0].split(':')[1];
         parts.push({ inlineData: { data: base64Data, mimeType } });
     }
     if (msg.content) {
         parts.push({ text: msg.content });
     }
     return {
         role: msg.role,
         parts: parts
     };
  });
  
  // Important: The "User" message that was just added is already in 'history' passed to this function
  // because we updated the UI optimistically. So 'contents' includes the latest message.
  
  return ai.models.generateContentStream({
    model: MODELS.FLASH,
    contents: contents,
    config: {
      systemInstruction: systemInstruction,
    },
  });
};

// --- Live Interface ---

export interface LiveSessionCallbacks {
  onOpen: () => void;
  onMessage: (message: LiveServerMessage) => void;
  onError: (e: ErrorEvent) => void;
  onClose: (e: CloseEvent) => void;
}

export const connectLiveSession = (callbacks: LiveSessionCallbacks, voiceName: string = 'Zephyr') => {
  return ai.live.connect({
    model: MODELS.LIVE,
    callbacks: {
      onopen: callbacks.onOpen,
      onmessage: callbacks.onMessage,
      onerror: callbacks.onError,
      onclose: callbacks.onClose,
    },
    config: {
      responseModalities: [Modality.AUDIO],
      speechConfig: {
        voiceConfig: { prebuiltVoiceConfig: { voiceName } },
      },
      systemInstruction: SYSTEM_INSTRUCTION,
    },
  });
};