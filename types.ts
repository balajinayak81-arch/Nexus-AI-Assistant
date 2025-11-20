import { Type } from '@google/genai';

export enum AppMode {
  CHAT = 'CHAT',
  LIVE = 'LIVE',
}

export interface ChatMessage {
  id: string;
  role: 'user' | 'model' | 'system';
  content: string;
  timestamp: number;
  image?: string; // Base64 string
  isError?: boolean;
}

export interface ChatSession {
  id: string;
  title: string;
  messages: ChatMessage[];
  createdAt: number;
  personaId?: string;
}

export interface ModelConfig {
  modelName: string;
  displayName: string;
  description: string;
}

export interface LiveConnectionState {
  isConnected: boolean;
  isSpeaking: boolean;
  volume: number;
  error: string | null;
}

// Types for the Live API interactions
export type PcmAudio = {
  data: string; // base64 encoded
  mimeType: string;
};

export interface LiveConfig {
  voiceName: string;
}