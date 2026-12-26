/* ============ Nexora AI shared types ============ */

export type ApiStyle = 'openai' | 'anthropic' | 'gemini';

export interface ProviderDef {
  id: string;
  name: string;
  site: string;
  docs: string;
  baseUrl: string;
  apiStyle: ApiStyle;
  /** Header used to carry the secret, per style */
  keyEnvHint: string;
  /** Model ids confirmed from official sources (checked date in providers.ts) */
  models: string[];
  modelsSource?: string;
  popular?: boolean;
  keyless?: boolean;
  custom?: boolean;
}

export type KeyStatus = 'unknown' | 'ok' | 'error';

export interface ApiKeyRecord {
  id: string;
  providerId: string;
  name: string;
  /** Secret — lives ONLY on the server, never returned in full */
  secret: string;
  baseUrl?: string;
  createdAt: string;
  status: KeyStatus;
  lastCheck?: string;
  error?: string;
  isDefault?: boolean;
}

export interface KeyMasked {
  id: string;
  providerId: string;
  name: string;
  masked: string;
  baseUrl?: string;
  createdAt: string;
  status: KeyStatus;
  lastCheck?: string;
  error?: string;
  isDefault?: boolean;
}

export interface ProviderStatus {
  id: string;
  connected: boolean;
  keys: number;
  error: boolean;
  favorite: boolean;
  status: KeyStatus;
}

export interface ChatMessage {
  id: string;
  role: 'user' | 'assistant' | 'system';
  content: string;
  ts: number;
  model?: string;
  error?: boolean;
}

export interface ChatThread {
  id: string;
  title: string;
  messages: ChatMessage[];
  model: string;
  createdAt: number;
  updatedAt: number;
  mode?: 'chat' | 'agent';
}

export interface StatsRow {
  label: string;
  value: string | number;
  hint?: string;
}

export interface LogRow {
  id: string;
  ts: number;
  provider?: string;
  model?: string;
  action: string;
  status: 'ok' | 'error';
  latencyMs?: number;
  tokensIn?: number;
  tokensOut?: number;
  error?: string;
}

export interface NewsItem {
  title: string;
  url: string;
  source: string;
  ts: number;
  summary?: string;
  image?: string;
}

export interface MemoryItem {
  id: string;
  title: string;
  content: string;
  createdAt: number;
}

export interface PromptItem {
  id: string;
  title: string;
  content: string;
  category: string;
  createdAt: number;
  uses: number;
}

export interface McpServer {
  id: string;
  name: string;
  transport: 'stdio' | 'http';
  command?: string;
  url?: string;
  status?: 'unknown' | 'up' | 'down';
  lastCheck?: string;
  error?: string;
}

export interface FileNode {
  name: string;
  path: string;
  type: 'file' | 'dir';
  children?: FileNode[];
}

export interface LiveStatus {
  running: boolean;
  port?: number;
  url?: string;
  startedAt?: number;
}
