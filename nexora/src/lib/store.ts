import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import type { ChatThread, ChatMessage, MemoryItem, PromptItem } from './types';

/* ============ Profile & appearance ============ */
interface ProfileState {
  name: string;
  nickname: string;
  avatar: string | null;
  accent: string;
  accent2: string;
  compact: boolean;
  bg: string | null;
  setName: (v: string) => void;
  setNickname: (v: string) => void;
  setAvatar: (v: string | null) => void;
  setAccent: (a: string, a2: string) => void;
  setCompact: (v: boolean) => void;
  setBg: (v: string | null) => void;
}

export const useProfile = create<ProfileState>()(
  persist(
    (set) => ({
      name: 'KILL No',
      nickname: 'killno',
      avatar: null,
      accent: '#ff8a1e',
      accent2: '#ff6a00',
      compact: false,
      bg: null,
      setName: (name) => set({ name }),
      setNickname: (nickname) => set({ nickname }),
      setAvatar: (avatar) => set({ avatar }),
      setAccent: (accent, accent2) => {
        document.documentElement.style.setProperty('--accent', accent);
        document.documentElement.style.setProperty('--accent-2', accent2);
        set({ accent, accent2 });
      },
      setCompact: (compact) => set({ compact }),
      setBg: (bg) => set({ bg }),
    }),
    { name: 'nexora.profile' },
  ),
);

/* ============ Chats ============ */
interface ChatsState {
  threads: ChatThread[];
  activeId: string | null;
  defaultModel: string;
  createThread: (model?: string, title?: string) => string;
  removeThread: (id: string) => void;
  renameThread: (id: string, title: string) => void;
  setActive: (id: string | null) => void;
  addMessage: (threadId: string, msg: ChatMessage) => void;
  patchMessage: (threadId: string, msgId: string, patch: Partial<ChatMessage>) => void;
  setDefaultModel: (m: string) => void;
  clearAll: () => void;
}

const uid = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36);

export const useChats = create<ChatsState>()(
  persist(
    (set, get) => ({
      threads: [],
      activeId: null,
      defaultModel: 'gpt-4o',
      createThread: (model, title) => {
        const id = uid();
        const thread: ChatThread = {
          id,
          title: title || 'Новый чат',
          messages: [],
          model: model || get().defaultModel,
          createdAt: Date.now(),
          updatedAt: Date.now(),
          mode: 'chat',
        };
        set((s) => ({ threads: [thread, ...s.threads], activeId: id }));
        return id;
      },
      removeThread: (id) =>
        set((s) => {
          const threads = s.threads.filter((t) => t.id !== id);
          return {
            threads,
            activeId: s.activeId === id ? (threads[0]?.id ?? null) : s.activeId,
          };
        }),
      renameThread: (id, title) =>
        set((s) => ({
          threads: s.threads.map((t) => (t.id === id ? { ...t, title } : t)),
        })),
      setActive: (activeId) => set({ activeId }),
      addMessage: (threadId, msg) =>
        set((s) => ({
          threads: s.threads.map((t) =>
            t.id === threadId
              ? {
                  ...t,
                  messages: [...t.messages, msg],
                  updatedAt: Date.now(),
                  title:
                    t.messages.length === 0 && msg.role === 'user'
                      ? msg.content.slice(0, 42) + (msg.content.length > 42 ? '…' : '')
                      : t.title,
                }
              : t,
          ),
        })),
      patchMessage: (threadId, msgId, patch) =>
        set((s) => ({
          threads: s.threads.map((t) =>
            t.id === threadId
              ? {
                  ...t,
                  updatedAt: Date.now(),
                  messages: t.messages.map((m) => (m.id === msgId ? { ...m, ...patch } : m)),
                }
              : t,
          ),
        })),
      setDefaultModel: (defaultModel) => set({ defaultModel }),
      clearAll: () => set({ threads: [], activeId: null }),
    }),
    { name: 'nexora.chats' },
  ),
);

/* ============ Prompts & memory (client library) ============ */
interface LibraryState {
  prompts: PromptItem[];
  memory: MemoryItem[];
  addPrompt: (p: Omit<PromptItem, 'id' | 'createdAt' | 'uses'>) => void;
  removePrompt: (id: string) => void;
  bumpPrompt: (id: string) => void;
  addMemory: (m: Omit<MemoryItem, 'id' | 'createdAt'>) => void;
  removeMemory: (id: string) => void;
}

export const useLibrary = create<LibraryState>()(
  persist(
    (set) => ({
      prompts: [
        {
          id: 'p1',
          title: 'Объяснить концепт',
          content:
            'Объясни мне сложную концепцию простыми словами. Структура ответа: 1) одна фраза суть, 2) простая аналогия, 3) три ключевых пункта, 4) пример из жизни.',
          category: 'Обучение',
          createdAt: Date.now(),
          uses: 0,
        },
        {
          id: 'p2',
          title: 'Ревью кода',
          content:
            'Проведи ревью приложенного кода. Укажи: критичные ошибки, проблемы безопасности, узкие места производительности, улучшения читаемости. Формат: списком поseverity.',
          category: 'Код',
          createdAt: Date.now(),
          uses: 0,
        },
        {
          id: 'p3',
          title: 'Структурировать заметки',
          content:
            'Преврати сырой текст в структурированные заметки: заголовки, списки, выделенные ключевые тезисы и раздел «Вопросы».',
          category: 'Работа с текстом',
          createdAt: Date.now(),
          uses: 0,
        },
      ],
      memory: [],
      addPrompt: (p) =>
        set((s) => ({
          prompts: [
            { ...p, id: uid(), createdAt: Date.now(), uses: 0 },
            ...s.prompts,
          ],
        })),
      removePrompt: (id) => set((s) => ({ prompts: s.prompts.filter((p) => p.id !== id) })),
      bumpPrompt: (id) =>
        set((s) => ({
          prompts: s.prompts.map((p) => (p.id === id ? { ...p, uses: p.uses + 1 } : p)),
        })),
      addMemory: (m) =>
        set((s) => ({ memory: [{ ...m, id: uid(), createdAt: Date.now() }, ...s.memory] })),
      removeMemory: (id) => set((s) => ({ memory: s.memory.filter((m) => m.id !== id) })),
    }),
    { name: 'nexora.library' },
  ),
);

/* ============ UI: modals, toasts, notifications ============ */
export interface Notification {
  id: string;
  title: string;
  body: string;
  ts: number;
  read: boolean;
  kind: 'info' | 'ok' | 'error';
}

interface UiState {
  profileOpen: boolean;
  paletteOpen: boolean;
  toasts: { id: string; text: string; kind: 'ok' | 'error' | 'info' }[];
  notifications: Notification[];
  /** Глобальные анимации интерфейса (сохраняется, стартует из prefers-reduced-motion) */
  motion: boolean;
  setProfileOpen: (v: boolean) => void;
  setPaletteOpen: (v: boolean) => void;
  setMotion: (v: boolean) => void;
  toast: (text: string, kind?: 'ok' | 'error' | 'info') => void;
  dropToast: (id: string) => void;
  notify: (n: Omit<Notification, 'id' | 'ts' | 'read'>) => void;
  readAll: () => void;
}

function initialMotion(): boolean {
  // Motion is globally disabled (requested) — orbit rings in the heroes keep rotating.
  return false;
}

/* ---------- Настройки генерации (общие для чата и главной, сохраняются) ---------- */
export interface GenSettings {
  temperature: number;
  maxTokens: number;
  system: string;
}

const GEN_DEFAULT: GenSettings = { temperature: 0.7, maxTokens: 2048, system: '' };

function loadGen(): GenSettings {
  try {
    const raw = localStorage.getItem('nexora:gen');
    if (raw) return { ...GEN_DEFAULT, ...JSON.parse(raw) };
  } catch {
    /* localStorage недоступен */
  }
  return { ...GEN_DEFAULT };
}

export const useGen = create<{ gen: GenSettings; setGen: (p: Partial<GenSettings>) => void }>()((set) => ({
  gen: loadGen(),
  setGen: (p) =>
    set((s) => {
      const gen = { ...s.gen, ...p };
      try {
        localStorage.setItem('nexora:gen', JSON.stringify(gen));
      } catch {
        /* localStorage недоступен */
      }
      return { gen };
    }),
}));

export const useUi = create<UiState>()((set, get) => ({
  profileOpen: false,
  paletteOpen: false,
  toasts: [],
  notifications: [
    {
      id: 'w1',
      title: 'Добро пожаловать в Nexora AI',
      body: 'Подключите первый API-ключ в API Manager, чтобы начать общение с моделями.',
      ts: Date.now(),
      read: false,
      kind: 'info',
    },
    {
      id: 'w2',
      title: 'Система в порядке',
      body: 'Сервер Nexora работает штатно. Все сервисы доступны.',
      ts: Date.now() - 60_000,
      read: false,
      kind: 'ok',
    },
    {
      id: 'w3',
      title: 'Совет',
      body: 'Нажмите Ctrl + K, чтобы быстро перейти к чату, провайдерам или инструментам.',
      ts: Date.now() - 120_000,
      read: false,
      kind: 'info',
    },
  ],
  motion: initialMotion(),
  setProfileOpen: (profileOpen) => set({ profileOpen }),
  setPaletteOpen: (paletteOpen) => set({ paletteOpen }),
  setMotion: (motion) => {
    try {
      localStorage.setItem('nexora:motion', motion ? '1' : '0');
    } catch {
      /* localStorage недоступен */
    }
    set({ motion });
  },
  toast: (text, kind = 'info') => {
    const id = uid();
    set((s) => ({ toasts: [...s.toasts, { id, text, kind }] }));
    setTimeout(() => get().dropToast(id), 3800);
  },
  dropToast: (id) => set((s) => ({ toasts: s.toasts.filter((t) => t.id !== id) })),
  notify: (n) =>
    set((s) => ({
      notifications: [
        { ...n, id: uid(), ts: Date.now(), read: false },
        ...s.notifications,
      ].slice(0, 40),
    })),
  readAll: () =>
    set((s) => ({ notifications: s.notifications.map((n) => ({ ...n, read: true })) })),
}));

/**
 * Flush persisted state explicitly — called on pagehide/beforeunload so the
 * latest state is on localStorage before the Electron renderer dies.
 * Zustand persist already writes on every state change; this is a final belt
 * and braces.
 */
export function flushPersist() {
  try {
    const write = (key: string, state: unknown) => {
      try {
        localStorage.setItem(key, JSON.stringify({ state, version: 0 }));
      } catch {
        /* localStorage недоступен */
      }
    };
    write('nexora.profile', useProfile.getState());
    write('nexora.chats', useChats.getState());
    write('nexora.library', useLibrary.getState());
    try {
      localStorage.setItem('nexora:gen', JSON.stringify(useGen.getState().gen));
    } catch {
      /* ignore */
    }
  } catch {
    /* ignore */
  }
}
