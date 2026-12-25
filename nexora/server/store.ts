import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import crypto from 'node:crypto';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
export const ROOT = process.env.NEXORA_ROOT || path.resolve(__dirname, '..');
export const DATA_DIR = process.env.NEXORA_DATA_DIR || path.join(ROOT, 'data');
export const WORKSPACE = process.env.NEXORA_WORKSPACE || path.join(ROOT, 'workspace');

for (const d of [DATA_DIR, WORKSPACE]) fs.mkdirSync(d, { recursive: true });

export function readJson<T>(name: string, fallback: T): T {
  try {
    const raw = fs.readFileSync(path.join(DATA_DIR, name), 'utf8');
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

export function writeJson(name: string, value: unknown): void {
  const tmp = path.join(DATA_DIR, `.${name}.tmp`);
  fs.writeFileSync(tmp, JSON.stringify(value, null, 2));
  fs.renameSync(tmp, path.join(DATA_DIR, name));
}

export const uid = (p = '') =>
  p + crypto.randomBytes(6).toString('hex') + Date.now().toString(36);

/* ---------- seed starter projects (real, editable files) ---------- */
function seedWorkspace(): void {
  const siteDir = path.join(WORKSPACE, 'AI-Website');
  const botDir = path.join(WORKSPACE, 'Telegram-Bot');
  fs.mkdirSync(siteDir, { recursive: true });
  fs.mkdirSync(botDir, { recursive: true });

  const indexHtml = path.join(siteDir, 'index.html');
  if (!fs.existsSync(indexHtml)) {
    fs.writeFileSync(
      indexHtml,
      `<!doctype html>
<html lang="ru">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>AI Website — Nexora Starter</title>
  <style>
    * { margin: 0; box-sizing: border-box; font-family: system-ui, sans-serif; }
    body { min-height: 100vh; display: grid; place-items: center;
      background: radial-gradient(60% 50% at 70% 10%, #1c1408, #070708 70%); color: #f4f4f6; }
    .card { max-width: 560px; padding: 42px; border: 1px solid rgba(255,255,255,.1);
      border-radius: 20px; background: rgba(255,255,255,.03); text-align: center; }
    h1 { font-size: 40px; letter-spacing: -.02em; }
    h1 span { color: #ff8a1e; }
    p { color: #a5a5ad; margin-top: 12px; line-height: 1.6; }
    button { margin-top: 24px; height: 44px; padding: 0 22px; border: 0; border-radius: 12px;
      background: linear-gradient(135deg,#ff9a2e,#ff7a00); color: #17100a; font-weight: 700; cursor: pointer; }
  </style>
</head>
<body>
  <div class="card">
    <h1>AI <span>Website</span></h1>
    <p>Стартовый проект из Code Studio. Изменяйте файлы, запускайте Live Server и смотрите результат в реальном времени.</p>
    <button onclick="alert('Оно работает!')">Проверить</button>
  </div>
</body>
</html>
`,
    );
  }

  const botPy = path.join(botDir, 'bot.py');
  if (!fs.existsSync(botPy)) {
    fs.writeFileSync(
      botPy,
      `"""Простой Telegram-бот на чистом Python (без зависимостей).
Запуск: BOT_TOKEN=... python bot.py
"""
import json
import os
import time
import urllib.request

TOKEN = os.environ.get("BOT_TOKEN", "")
API = f"https://api.telegram.org/bot{TOKEN}"


def call(method: str, params: dict) -> dict:
    req = urllib.request.Request(
        f"{API}/{method}",
        data=json.dumps(params).encode(),
        headers={"Content-Type": "application/json"},
    )
    with urllib.request.urlopen(req, timeout=30) as resp:
        return json.load(resp)


def main() -> None:
    if not TOKEN:
        raise SystemExit("Укажите переменную окружения BOT_TOKEN")
    offset = 0
    print("Бот запущен. Ctrl+C — остановка.")
    while True:
        updates = call("getUpdates", {"offset": offset, "timeout": 25}).get("result", [])
        for u in updates:
            offset = u["update_id"] + 1
            msg = u.get("message") or {}
            text = msg.get("text") or ""
            chat = msg.get("chat", {}).get("id")
            if text == "/start":
                call("sendMessage", {"chat_id": chat, "text": "Привет! Я бот из Nexora AI."})
            elif text:
                call("sendMessage", {"chat_id": chat, "text": f"Вы написали: {text}"})
        time.sleep(0.5)


if __name__ == "__main__":
    try:
        main()
    except KeyboardInterrupt:
        print("Остановлено.")
`,
    );
  }
}
seedWorkspace();

/* ---------- data models ---------- */
export interface StoredKey {
  id: string;
  providerId: string;
  name: string;
  secret: string;
  baseUrl?: string;
  createdAt: string;
  status: 'unknown' | 'ok' | 'error';
  lastCheck?: string;
  error?: string;
  isDefault?: boolean;
}

export interface ProvidersState {
  custom: {
    id: string;
    name: string;
    baseUrl: string;
    apiStyle: 'openai' | 'anthropic' | 'gemini';
    site?: string;
    docs?: string;
    keyEnvHint?: string;
    models?: string[];
    custom: true;
  }[];
  favorites: string[];
  fetched: Record<string, string[]>;
  overrides: Record<string, { baseUrl?: string }>;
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

export interface McpRow {
  id: string;
  name: string;
  transport: 'stdio' | 'http';
  command?: string;
  url?: string;
  status?: 'unknown' | 'up' | 'down';
  lastCheck?: string;
  error?: string;
}

export interface Permissions {
  exec: 'allow' | 'confirm' | 'deny';
  agentExec: 'allow' | 'confirm' | 'deny';
  fsWrite: 'allow' | 'confirm' | 'deny';
}

export const getKeys = () => readJson<StoredKey[]>('keys.json', []);
export const setKeys = (v: StoredKey[]) => writeJson('keys.json', v);

export const getProvidersState = () =>
  readJson<ProvidersState>('providers.json', { custom: [], favorites: [], fetched: {}, overrides: {} });
export const setProvidersState = (v: ProvidersState) => writeJson('providers.json', v);

export const getLogs = () => readJson<LogRow[]>('logs.json', []);
export function addLog(row: Omit<LogRow, 'id'>): void {
  const logs = getLogs();
  logs.unshift({ ...row, id: uid('l') });
  writeJson('logs.json', logs.slice(0, 600));
}

export const getMcp = () => readJson<McpRow[]>('mcp.json', []);
export const setMcp = (v: McpRow[]) => writeJson('mcp.json', v);

export const getPermissions = () =>
  readJson<Permissions>('permissions.json', {
    exec: 'confirm',
    agentExec: 'confirm',
    fsWrite: 'allow',
  });
export const setPermissions = (v: Permissions) => writeJson('permissions.json', v);

export function safePath(rel: string): string {
  const abs = path.resolve(WORKSPACE, rel || '.');
  if (abs !== WORKSPACE && !abs.startsWith(WORKSPACE + path.sep)) {
    throw new Error('Путь вне рабочей области');
  }
  return abs;
}
