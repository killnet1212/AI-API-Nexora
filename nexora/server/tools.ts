import fs from 'node:fs';
import path from 'node:path';
import { DATA_DIR, getKeys, readJson, writeJson, uid } from './store';
import {
  TOOL_CATALOG, TOOL_BY_ID, ToolDefinition, ToolPlan, ToolParameters,
} from './toolCatalog';

/* Runtime for registered tools. Secrets and response bodies never enter history. */

interface ToolKeyRecord { toolId: string; secret: string; createdAt: string }
interface ToolSettings {
  enabled: Record<string, boolean>;
  lastTest: Record<string, { ok: boolean; ts: number; status: number }>;
}
export interface ToolHistoryRow {
  id: string;
  ts: number;
  toolId: string;
  status: 'ok' | 'error' | 'cached';
  statusCode: number;
  latencyMs: number;
  error?: string;
}

const SETTINGS_FILE = 'tool-settings.json';
const HISTORY_FILE = 'tool-history.json';
const KEYS_FILE = 'tool-keys.json';
const MAX_GLOBAL_REQUESTS = 3;
const MAX_RESPONSE_BYTES = 750_000;
const inFlight = new Set<string>();
let globalRequests = 0;
const cache = new Map<string, { expires: number; data: unknown }>();

function readKeys(): ToolKeyRecord[] {
  try {
    const raw = fs.readFileSync(path.join(DATA_DIR, KEYS_FILE), 'utf8');
    const value = JSON.parse(raw);
    return Array.isArray(value) ? value : [];
  } catch { return []; }
}
function writeKeys(rows: ToolKeyRecord[]): void {
  const file = path.join(DATA_DIR, KEYS_FILE);
  const tmp = path.join(DATA_DIR, `.${KEYS_FILE}.tmp`);
  fs.writeFileSync(tmp, JSON.stringify(rows, null, 2), { mode: 0o600 });
  fs.renameSync(tmp, file);
  fs.chmodSync(file, 0o600);
}
function readSettings(): ToolSettings {
  return readJson<ToolSettings>(SETTINGS_FILE, { enabled: {}, lastTest: {} });
}
function saveSettings(value: ToolSettings): void { writeJson(SETTINGS_FILE, value); }
function readHistory(): ToolHistoryRow[] { return readJson<ToolHistoryRow[]>(HISTORY_FILE, []); }
function addHistory(row: Omit<ToolHistoryRow, 'id'>): void {
  const rows = readHistory();
  rows.unshift({ ...row, id: uid('th') });
  writeJson(HISTORY_FILE, rows.slice(0, 200));
}

export function getToolSecret(toolId: string): string | undefined {
  const own = readKeys().find((k) => k.toolId === toolId);
  if (own?.secret) return own.secret;
  /* Reuse an existing API Manager key only for the matching provider. */
  if (toolId === 'github' || toolId === 'coingecko') {
    return getKeys().find((k) => k.providerId === toolId && k.secret)?.secret;
  }
  return undefined;
}
function masked(secret: string): string {
  return secret.length <= 8 ? '••••••••' : `${secret.slice(0, 4)}…${secret.slice(-4)}`;
}
export function setToolSecret(toolId: string, secret: string): { masked: string } {
  const def = TOOL_BY_ID.get(toolId);
  if (!def?.implemented || def.auth === 'none') throw new ToolError(400, 'Для этого инструмента ключ не нужен или интеграция не реализована');
  const clean = String(secret || '').trim();
  if (!clean || clean.length > 512) throw new ToolError(400, 'Ключ должен содержать от 1 до 512 символов');
  const rows = readKeys().filter((k) => k.toolId !== toolId);
  rows.push({ toolId, secret: clean, createdAt: new Date().toISOString() });
  writeKeys(rows);
  return { masked: masked(clean) };
}
export function deleteToolSecret(toolId: string): void {
  writeKeys(readKeys().filter((k) => k.toolId !== toolId));
}

function defaultEnabled(def: ToolDefinition): boolean {
  /* Optional-key and uncached/random services must be opted into explicitly. */
  return def.implemented && !def.requiresKey && !def.optionalKey && def.cacheMs > 0;
}
function publicTool(def: ToolDefinition) {
  const settings = readSettings();
  const hasKey = !!getToolSecret(def.id);
  const enabled = settings.enabled[def.id] ?? defaultEnabled(def);
  const last = settings.lastTest[def.id];
  const status = !def.implemented ? 'unimplemented'
    : def.requiresKey && !hasKey ? 'key-required'
      : !enabled ? 'disabled'
        : last?.ok ? 'connected' : 'ready';
  return {
    id: def.id, name: def.name, category: def.category, description: def.description,
    site: def.site, docs: def.docs, auth: def.auth, requiresKey: def.requiresKey,
    optionalKey: !!def.optionalKey, implemented: def.implemented, parameters: def.parameters,
    testArgs: def.testArgs, enabled, hasKey, connected: status === 'connected',
    status, lastTest: last || null, masked: hasKey ? masked(getToolSecret(def.id) || '') : '',
  };
}
export function listTools() { return TOOL_CATALOG.map(publicTool); }
export function getTool(id: string) {
  const def = TOOL_BY_ID.get(id);
  return def ? publicTool(def) : null;
}
export function setToolEnabled(id: string, enabled: boolean): void {
  const def = TOOL_BY_ID.get(id);
  if (!def) throw new ToolError(404, 'Инструмент не найден');
  if (!def.implemented && enabled) throw new ToolError(400, 'Эта интеграция ещё не реализована');
  if (enabled && def.requiresKey && !getToolSecret(id)) throw new ToolError(400, 'Сначала сохраните API-ключ этого сервиса');
  const settings = readSettings();
  settings.enabled[id] = enabled;
  saveSettings(settings);
}
export function markToolTest(id: string, ok: boolean, status: number): void {
  const settings = readSettings();
  settings.lastTest[id] = { ok, ts: Date.now(), status };
  saveSettings(settings);
}
export function getToolHistory(limit = 100): ToolHistoryRow[] {
  return readHistory().slice(0, Math.max(1, Math.min(Number(limit) || 100, 200)));
}
export function clearToolHistory(): void { writeJson(HISTORY_FILE, []); }
export function getToolMonitoring() {
  const rows = readHistory();
  const day = Date.now() - 86400000;
  const byTool = new Map<string, number>();
  for (const row of rows) byTool.set(row.toolId, (byTool.get(row.toolId) || 0) + 1);
  return {
    total: rows.length,
    last24h: rows.filter((r) => r.ts >= day).length,
    errors: rows.filter((r) => r.status === 'error').length,
    active: globalRequests,
    cacheEntries: cache.size,
    byTool: [...byTool.entries()].map(([toolId, count]) => ({ toolId, count })),
    /* No provider quota is inferred from a successful request. */
    confirmedLimits: [],
  };
}

export class ToolError extends Error {
  status: number;
  retryAfter?: number;
  constructor(status: number, message: string, retryAfter?: number) {
    super(message);
    this.status = status;
    this.retryAfter = retryAfter;
  }
}

function validate(def: ToolDefinition, input: unknown): Record<string, any> {
  if (!input || typeof input !== 'object' || Array.isArray(input)) throw new ToolError(400, 'Аргументы должны быть объектом');
  const args = input as Record<string, any>;
  const schema: ToolParameters = def.parameters;
  const allowed = new Set(Object.keys(schema.properties));
  for (const key of Object.keys(args)) if (!allowed.has(key)) throw new ToolError(400, `Неизвестный аргумент: ${key}`);
  for (const key of schema.required || []) if (args[key] === undefined || args[key] === null || args[key] === '') throw new ToolError(400, `Обязательный аргумент: ${key}`);
  for (const [key, value] of Object.entries(args)) {
    if (value === undefined || value === null) continue;
    const rule = schema.properties[key];
    if (rule.type === 'string') {
      if (typeof value !== 'string') throw new ToolError(400, `${key}:Expected string`);
      if (rule.maxLength && value.length > rule.maxLength) throw new ToolError(400, `${key}: слишком длинная строка`);
      if (rule.enum && !rule.enum.includes(value)) throw new ToolError(400, `${key}: недопустимое значение`);
      if (rule.pattern && !(new RegExp(rule.pattern).test(value))) throw new ToolError(400, `${key}: некорректный формат`);
    } else if (rule.type === 'boolean') {
      if (typeof value !== 'boolean') throw new ToolError(400, `${key}: expected boolean`);
    } else {
      if (typeof value !== 'number' || !Number.isFinite(value)) throw new ToolError(400, `${key}: expected number`);
      if (rule.type === 'integer' && !Number.isInteger(value)) throw new ToolError(400, `${key}: expected integer`);
      if (rule.min !== undefined && value < rule.min) throw new ToolError(400, `${key}: меньше минимума`);
      if (rule.max !== undefined && value > rule.max) throw new ToolError(400, `${key}: больше максимума`);
    }
  }
  if ((def.id === 'open-meteo' || def.id === 'air-quality') && !args.city && (typeof args.latitude !== 'number' || typeof args.longitude !== 'number')) {
    throw new ToolError(400, 'Укажите город или широту и долготу');
  }
  return args;
}

function assertFixedUrl(def: ToolDefinition, plan: ToolPlan): URL {
  let u: URL;
  try { u = new URL(plan.url); } catch { throw new ToolError(500, 'Некорректный адрес инструмента'); }
  if (u.protocol !== 'https:' || u.username || u.password || !def.origins.includes(u.origin) || !u.pathname.startsWith(def.pathPrefix)) {
    throw new ToolError(400, 'Адрес не зарегистрирован для этого инструмента');
  }
  return u;
}
function safeUpstreamMessage(body: string, status: number, secret?: string): string {
  let message = '';
  try {
    const j = JSON.parse(body);
    message = String(j?.error?.message || j?.message || j?.error || '');
  } catch { message = body.slice(0, 180); }
  if (secret) message = message.split(secret).join('[редактировано]');
  message = message.replace(/https?:\/\/\S+/g, '[url]')
    .replace(/\b(?:\d{1,3}\.){3}\d{1,3}\b/g, '[ip]')
    .replace(/[\r\n]+/g, ' ').slice(0, 180);
  return message || `HTTP ${status}`;
}
async function fetchFixed(def: ToolDefinition, plan: ToolPlan, secret?: string, signal?: AbortSignal): Promise<unknown> {
  const u = assertFixedUrl(def, plan);
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 15000);
  const abort = () => controller.abort();
  signal?.addEventListener('abort', abort, { once: true });
  try {
    const method = plan.method || 'GET';
    const headers: Record<string, string> = { Accept: 'application/json', 'User-Agent': 'NexoraAI/1.0', ...(plan.headers || {}) };
    if (plan.body !== undefined) headers['Content-Type'] = 'application/json';
    const response = await fetch(u, {
      method, headers, body: plan.body === undefined ? undefined : JSON.stringify(plan.body),
      redirect: 'manual', signal: controller.signal,
    });
    if (response.status >= 300 && response.status < 400) throw new ToolError(502, `HTTP ${response.status}: редирект не разрешён`);
    const length = Number(response.headers.get('content-length') || 0);
    if (length > MAX_RESPONSE_BYTES) throw new ToolError(502, 'Ответ провайдера слишком большой');
    const text = await response.text();
    if (new Blob([text]).size > MAX_RESPONSE_BYTES) throw new ToolError(502, 'Ответ провайдера слишком большой');
    let data: unknown = text;
    try { data = JSON.parse(text); } catch { /* text endpoints are allowed */ }
    if (!response.ok) {
      const retry = Number(response.headers.get('retry-after') || 0);
      throw new ToolError(response.status, safeUpstreamMessage(text, response.status, secret), Number.isFinite(retry) && retry > 0 ? retry : undefined);
    }
    return data;
  } catch (e: any) {
    if (e instanceof ToolError) throw e;
    if (e?.name === 'AbortError') throw new ToolError(408, signal?.aborted ? 'Запрос отменён' : 'Превышен таймаут провайдера');
    throw new ToolError(502, 'Нет соединения с провайдером или ответ некорректен');
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener('abort', abort);
  }
}

function cacheKey(def: ToolDefinition, args: Record<string, any>): string {
  return `${def.id}:${JSON.stringify(args, Object.keys(args).sort())}`;
}

export async function executeTool(id: string, input: unknown, signal?: AbortSignal): Promise<{ data: unknown; cached: boolean; latencyMs: number }> {
  const def = TOOL_BY_ID.get(id);
  if (!def) throw new ToolError(404, 'Инструмент не найден');
  const started = Date.now();
  let statusCode = 200;
  try {
    if (!def.implemented || !def.plan) throw new ToolError(400, 'Эта интеграция ещё не реализована');
    const args = validate(def, input);
    const secret = getToolSecret(id);
    if (def.requiresKey && !secret) throw new ToolError(400, 'Для этого сервиса нужен API-ключ');
    const key = cacheKey(def, args);
    if (def.cacheMs > 0) {
      const hit = cache.get(key);
      if (hit && hit.expires > Date.now()) {
        addHistory({ ts: started, toolId: id, status: 'cached', statusCode: 200, latencyMs: Date.now() - started });
        return { data: hit.data, cached: true, latencyMs: Date.now() - started };
      }
    }
    if (inFlight.has(id)) throw new ToolError(409, 'Этот запрос уже выполняется');
    if (globalRequests >= MAX_GLOBAL_REQUESTS) throw new ToolError(429, 'Достигнут локальный лимит параллельных запросов', 1);
    inFlight.add(id);
    globalRequests++;
    try {
      const plan = await def.plan(args, secret);
      const data = await fetchFixed(def, plan, secret, signal);
      if (def.cacheMs > 0) cache.set(key, { expires: Date.now() + def.cacheMs, data });
      statusCode = 200;
      addHistory({ ts: started, toolId: id, status: 'ok', statusCode, latencyMs: Date.now() - started });
      return { data, cached: false, latencyMs: Date.now() - started };
    } finally {
      inFlight.delete(id);
      globalRequests--;
    }
  } catch (e: any) {
    const err = e instanceof ToolError ? e : new ToolError(500, 'Внутренняя ошибка инструмента');
    statusCode = err.status;
    /* Upstream error bodies can contain IPs or other confidential data. */
    const historyError = err.status >= 400 && err.status !== 400 && err.status !== 404 && err.status !== 409
      ? `HTTP ${err.status}`
      : err.message.slice(0, 180);
    addHistory({ ts: started, toolId: id, status: 'error', statusCode, latencyMs: Date.now() - started, error: historyError });
    throw err;
  }
}

export function toolsForAI(): any[] {
  const settings = readSettings();
  return TOOL_CATALOG.filter((def) => {
    if (!def.implemented || !def.plan) return false;
    const enabled = settings.enabled[def.id] ?? defaultEnabled(def);
    return enabled && (!def.requiresKey || !!getToolSecret(def.id));
  }).map((def) => ({
    type: 'function',
    function: { name: def.id, description: def.description, parameters: def.parameters },
  }));
}
