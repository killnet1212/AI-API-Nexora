/* ============================================================
   Nexora AI — provider adapters (OpenAI / Anthropic / Gemini)
   Streams unified SSE: {delta} | {usage} | {error} | [DONE]
   ============================================================ */
import { PROVIDERS, guessProviderByModel } from '../src/lib/providers';
import {
  getKeys, getProvidersState, addLog, StoredKey,
} from './store';

export interface ChatMsg {
  role: 'user' | 'assistant' | 'system' | 'tool';
  content: string;
  tool_call_id?: string;
  name?: string;
}

export interface ChatReq {
  model: string;
  messages: ChatMsg[];
  system?: string;
  temperature?: number;
  maxTokens?: number;
  providerId?: string;
  tools?: any[];
  stream?: boolean;
}

export interface Resolved {
  key: StoredKey;
  providerId: string;
  baseUrl: string;
  apiStyle: 'openai' | 'anthropic' | 'gemini';
}

export function allProviders() {
  const st = getProvidersState();
  const custom = st.custom.map((c) => ({
    id: c.id,
    name: c.name,
    site: c.site || '',
    docs: c.docs || '',
    baseUrl: c.baseUrl,
    apiStyle: c.apiStyle,
    keyEnvHint: c.keyEnvHint || '…',
    models: c.models || [],
    custom: true as const,
  }));
  return [...PROVIDERS, ...custom];
}

export function providerMeta(pid: string) {
  return allProviders().find((p) => p.id === pid) || null;
}

export function mergedModels(pid: string): string[] {
  const st = getProvidersState();
  const meta = providerMeta(pid);
  const official = meta?.models || [];
  const fetched = st.fetched[pid] || [];
  const seen = new Set<string>();
  const out: string[] = [];
  for (const m of [...fetched, ...official]) {
    if (m && !seen.has(m)) {
      seen.add(m);
      out.push(m);
    }
  }
  return out;
}

/** Бесплатный мозг без ключа (keyless-провайдеры каталога) */
function freeResolve(pid: string): Resolved | null {
  const meta = providerMeta(pid);
  if (!meta || !(meta as any).keyless || !meta.baseUrl) return null;
  const fakeKey: StoredKey = {
    id: 'free',
    providerId: pid,
    name: 'Бесплатный доступ',
    secret: '',
    baseUrl: meta.baseUrl,
    createdAt: new Date().toISOString(),
    status: 'ok',
    isDefault: true,
  };
  return {
    key: fakeKey,
    providerId: pid,
    baseUrl: meta.baseUrl,
    apiStyle: ((meta as any).apiStyle || 'openai') as Resolved['apiStyle'],
  };
}

export function resolveForModel(model: string, providerId?: string): Resolved | { error: string } {
  const keys = getKeys();
  const st = getProvidersState();

  const pick = (pid: string): Resolved | null => {
    const list = keys.filter((k) => k.providerId === pid);
    if (!list.length) return null;
    const key = list.find((k) => k.isDefault) || list[0];
    const meta = providerMeta(pid);
    const baseUrl = key.baseUrl || st.overrides[pid]?.baseUrl || meta?.baseUrl || '';
    return { key, providerId: pid, baseUrl, apiStyle: (meta?.apiStyle || 'openai') as Resolved['apiStyle'] };
  };

  if (providerId) {
    const r = pick(providerId);
    if (r) return r;
    const f = freeResolve(providerId);
    if (f) return f;
    if (!keys.length) return { error: 'Нет подключённых API-ключей. Добавьте ключ в API Manager.' };
    return { error: `Для провайдера «${providerId}» нет ключа.` };
  }

  const guess = guessProviderByModel(model);
  if (guess) {
    const r = pick(guess);
    if (r) return r;
    const f = freeResolve(guess);
    if (f) return f;
  }

  // модель бесплатного мозга (без ключа)
  const freeMeta = PROVIDERS.find((p) => (p as any).keyless && (p.models || []).includes(model));
  if (freeMeta) {
    const f = freeResolve(freeMeta.id);
    if (f) return f;
  }

  if (!keys.length) {
    return { error: 'Нет подключённых API-ключей. Добавьте ключ в API Manager.' };
  }

  for (const k of keys) {
    if (mergedModels(k.providerId).includes(model)) {
      const r = pick(k.providerId);
      if (r) return r;
    }
  }

  if (keys.length === 1) {
    const r = pick(keys[0].providerId);
    if (r) return r;
  }

  return {
    error: `Не удалось определить провайдер для модели «${model}». Укажите модель из подключённого провайдера.`,
  };
}

function joinUrl(base: string, suffix: string): string {
  const b = (base || '').replace(/\/+$/, '');
  return b + suffix;
}

/* ---------- model listing (real requests) ---------- */
export async function fetchModelIds(res: Resolved): Promise<string[]> {
  try {
    if (res.apiStyle === 'anthropic') {
      const r = await fetch(joinUrl(res.baseUrl, '/models'), {
        headers: { 'x-api-key': res.key.secret, 'anthropic-version': '2023-06-01' },
        signal: AbortSignal.timeout(12000),
      });
      if (!r.ok) throw new Error(String(r.status));
      const j: any = await r.json();
      return (j.data || []).map((m: any) => m.id).filter(Boolean);
    }
    if (res.apiStyle === 'gemini') {
      const r = await fetch(
        `${joinUrl(res.baseUrl, '/models')}?key=${encodeURIComponent(res.key.secret)}`,
        { signal: AbortSignal.timeout(12000) },
      );
      if (!r.ok) throw new Error(String(r.status));
      const j: any = await r.json();
      return (j.models || [])
        .map((m: any) => String(m.name || '').replace(/^models\//, ''))
        .filter((x: string) => x && !x.includes('embedding') && !x.includes('aqa'));
    }
    const r = await fetch(joinUrl(res.baseUrl, '/models'), {
      headers: { Authorization: `Bearer ${res.key.secret}` },
      signal: AbortSignal.timeout(12000),
    });
    if (!r.ok) throw new Error(`${r.status} ${r.statusText}`);
    const j: any = await r.json();
    return (j.data || []).map((m: any) => m.id).filter(Boolean);
  } catch (e: any) {
    throw new Error(`Запрос моделей не удался: ${e?.message || e}`);
  }
}

export async function checkKey(key: StoredKey): Promise<{ ok: boolean; error?: string; models?: string[] }> {
  const meta = providerMeta(key.providerId);
  if ((meta as any)?.keyless) return { ok: true, models: (meta as any).models || [] };
  const baseUrl = key.baseUrl || meta?.baseUrl || '';
  try {
    const ids = await fetchModelIds({
      key,
      providerId: key.providerId,
      baseUrl,
      apiStyle: (meta?.apiStyle || 'openai') as Resolved['apiStyle'],
    });
    return { ok: true, models: ids };
  } catch (e: any) {
    return { ok: false, error: e?.message || String(e) };
  }
}

/* ---------- unified response helpers ---------- */
export interface ChatResult {
  content: string;
  toolCalls?: { id: string; name: string; args: any }[];
  tokensIn: number;
  tokensOut: number;
  note?: string;
}

function sseWrite(res: import('express').Response, obj: unknown): void {
  res.write(`data: ${JSON.stringify(obj)}\n\n`);
}

function parseError(body: string, status: number): string {
  let raw: string;
  try {
    const j = JSON.parse(body);
    raw = j?.error?.message || j?.error?.status || j?.message || `Ошибка провайдера (${status})`;
  } catch {
    raw = body.slice(0, 300) || `Ошибка провайдера (${status})`;
  }
  if (/Free limit reached/i.test(raw)) {
    return 'Бесплатный лимит: 1 ответ каждые 45 секунд. Подождите немного или подключите свой API-ключ в API Manager для безлимита.';
  }
  if (/isn't on the Classic API|Free models:/i.test(raw)) {
    return 'Провайдер отклонил модель. Выберите модель openai-fast или подключите свой ключ.';
  }
  return raw;
}

/* ============================================================
   STREAMING CHAT
   ============================================================ */
export async function chatStream(
  req: ChatReq,
  res: import('express').Response,
  clientReq: import('http').IncomingMessage,
): Promise<void> {
  let resolved = resolveForModel(req.model, req.providerId);
  let note: string | undefined;
  if ('error' in resolved) {
    const free = resolveForModel('openai-fast', 'pollinations');
    if ('error' in free) {
      sseWrite(res, { error: resolved.error });
      res.write('data: [DONE]\n\n');
      res.end();
      return;
    }
    note = `${resolved.error} Отвечает бесплатный мозг Nexora (модель openai-fast, без ключа).`;
    resolved = free;
    req.model = 'openai-fast';
    delete req.providerId;
  }
  const { key, baseUrl, apiStyle } = resolved;
  const temperature = req.temperature ?? 0.7;
  const maxTokens = req.maxTokens ?? 2048;
  const started = Date.now();
  let tokensIn = 0;
  let tokensOut = 0;
  let content = '';

  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache, no-transform');
  res.setHeader('Connection', 'keep-alive');
  res.flushHeaders?.();

  const ac = new AbortController();
  const onClose = () => ac.abort();
  res.on('close', onClose);
  if (note) sseWrite(res, { note });

  try {
    if (apiStyle === 'anthropic') {
      const messages = req.messages.filter((m) => m.role === 'user' || m.role === 'assistant');
      const body = {
        model: req.model,
        max_tokens: maxTokens,
        temperature,
        system: req.system || undefined,
        messages: messages.map((m) => ({ role: m.role, content: m.content })),
        stream: true,
      };
      const r = await fetch(joinUrl(baseUrl, '/messages'), {
        method: 'POST',
        headers: {
          'x-api-key': key.secret,
          'anthropic-version': '2023-06-01',
          'content-type': 'application/json',
        },
        body: JSON.stringify(body),
        signal: ac.signal,
      });
      if (!r.ok || !r.body) throw new Error(parseError(await r.text(), r.status));
      await pumpAnthropic(r.body, res, {
        onDelta: (t) => {
          content += t;
          sseWrite(res, { delta: t });
        },
        onUsage: (i, o) => {
          tokensIn = i;
          tokensOut = o;
        },
      });
    } else if (apiStyle === 'gemini') {
      const contents = req.messages
        .filter((m) => m.role === 'user' || m.role === 'assistant')
        .map((m) => ({ role: m.role === 'assistant' ? 'model' : 'user', parts: [{ text: m.content }] }));
      const body: any = {
        contents,
        generationConfig: { temperature, maxOutputTokens: maxTokens },
      };
      if (req.system) body.systemInstruction = { parts: [{ text: req.system }] };
      const url = `${joinUrl(baseUrl, `/models/${req.model}`)}:generateContent?alt=sse&key=${encodeURIComponent(key.secret)}`;
      const r = await fetch(url, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(body),
        signal: ac.signal,
      });
      if (!r.ok || !r.body) throw new Error(parseError(await r.text(), r.status));
      await pumpGenericSse(r.body, res, {
        onDelta: (t) => {
          content += t;
          sseWrite(res, { delta: t });
        },
        onJson: (j) => {
          const u = j?.usageMetadata;
          if (u) {
            tokensIn = u.promptTokenCount || tokensIn;
            tokensOut = u.candidatesTokenCount || tokensOut;
          }
        },
      });
    } else {
      const messages: ChatMsg[] = [];
      if (req.system) messages.push({ role: 'system', content: req.system });
      messages.push(...req.messages);
      const body: any = {
        model: req.model,
        messages,
        temperature,
        max_tokens: maxTokens,
        stream: true,
      };
      if (req.providerId === 'openai') body.stream_options = { include_usage: true };
      if (req.tools?.length) body.tools = req.tools;
      const r = await fetch(joinUrl(baseUrl, '/chat/completions'), {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${key.secret}`,
          'content-type': 'application/json',
        },
        body: JSON.stringify(body),
        signal: ac.signal,
      });
      if (!r.ok || !r.body) throw new Error(parseError(await r.text(), r.status));
      await pumpOpenAi(r.body, res, {
        onDelta: (t) => {
          content += t;
          sseWrite(res, { delta: t });
        },
        onUsage: (i, o) => {
          tokensIn = i;
          tokensOut = o;
        },
      });
    }
    sseWrite(res, { usage: { tokensIn, tokensOut } });
    res.write('data: [DONE]\n\n');
    addLog({
      ts: Date.now(),
      provider: resolved.providerId,
      model: req.model,
      action: 'chat',
      status: 'ok',
      latencyMs: Date.now() - started,
      tokensIn,
      tokensOut,
    });
  } catch (e: any) {
    if (e?.name === 'AbortError') {
      addLog({
        ts: Date.now(),
        provider: resolved.providerId,
        model: req.model,
        action: 'chat',
        status: 'ok',
        latencyMs: Date.now() - started,
      });
    } else {
      const msg = e?.message || 'Сетевая ошибка провайдера';
      sseWrite(res, { error: msg });
      res.write('data: [DONE]\n\n');
      addLog({
        ts: Date.now(),
        provider: resolved.providerId,
        model: req.model,
        action: 'chat',
        status: 'error',
        latencyMs: Date.now() - started,
        error: msg,
      });
    }
  } finally {
    res.off('close', onClose);
    res.end();
  }
}

/* ============================================================
   NON-STREAMING CHAT (benchmark / agent)
   ============================================================ */
export async function chatOnce(req: ChatReq): Promise<ChatResult> {
  let resolved = resolveForModel(req.model, req.providerId);
  let note: string | undefined;
  if ('error' in resolved) {
    const free = resolveForModel('openai-fast', 'pollinations');
    if ('error' in free) throw new Error(resolved.error);
    note = `${resolved.error} Отвечает бесплатный мозг Nexora (модель openai-fast, без ключа).`;
    resolved = free;
    req.model = 'openai-fast';
    delete req.providerId;
  }
  const { key, baseUrl, apiStyle } = resolved;
  const temperature = req.temperature ?? 0.7;
  const maxTokens = req.maxTokens ?? 2048;
  const started = Date.now();
  const allowedTools = new Set<string>((req.tools || []).map((t: any) => t.function?.name).filter(Boolean));

  try {
    if (apiStyle === 'anthropic') {
      const messages = fallbackMessages(req.messages);
      const system = fallbackSystem(req);
      const r = await fetch(joinUrl(baseUrl, '/messages'), {
        method: 'POST',
        headers: {
          'x-api-key': key.secret,
          'anthropic-version': '2023-06-01',
          'content-type': 'application/json',
        },
        body: JSON.stringify({
          model: req.model,
          max_tokens: maxTokens,
          temperature,
          system: system || undefined,
          messages: messages.map((m) => ({ role: m.role, content: m.content })),
        }),
        signal: AbortSignal.timeout(120000),
      });
      const text = await r.text();
      if (!r.ok) throw new Error(parseError(text, r.status));
      const j = JSON.parse(text);
      const content = (j.content || []).map((c: any) => c.text || '').join('');
      const tokensIn = j.usage?.input_tokens || 0;
      const tokensOut = j.usage?.output_tokens || 0;
      addLog({
        ts: Date.now(), provider: resolved.providerId, model: req.model, action: 'chat',
        status: 'ok', latencyMs: Date.now() - started, tokensIn, tokensOut,
      });
      const fallback = req.tools?.length ? fallbackToolCall(content, allowedTools) : null;
      return { content, toolCalls: fallback ? [fallback] : undefined, tokensIn, tokensOut, note };
    }

    if (apiStyle === 'gemini') {
      const contents = fallbackMessages(req.messages)
        .map((m) => ({ role: m.role === 'assistant' ? 'model' : 'user', parts: [{ text: m.content }] }));
      const body: any = { contents, generationConfig: { temperature, maxOutputTokens: maxTokens } };
      const system = fallbackSystem(req);
      if (system) body.systemInstruction = { parts: [{ text: system }] };
      const url = `${joinUrl(baseUrl, `/models/${req.model}`)}:generateContent?key=${encodeURIComponent(key.secret)}`;
      const r = await fetch(url, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(120000),
      });
      const text = await r.text();
      if (!r.ok) throw new Error(parseError(text, r.status));
      const j = JSON.parse(text);
      const content = (j.candidates?.[0]?.content?.parts || []).map((p: any) => p.text || '').join('');
      const tokensIn = j.usageMetadata?.promptTokenCount || 0;
      const tokensOut = j.usageMetadata?.candidatesTokenCount || 0;
      addLog({
        ts: Date.now(), provider: resolved.providerId, model: req.model, action: 'chat',
        status: 'ok', latencyMs: Date.now() - started, tokensIn, tokensOut,
      });
      const fallback = req.tools?.length ? fallbackToolCall(content, allowedTools) : null;
      return { content, toolCalls: fallback ? [fallback] : undefined, tokensIn, tokensOut, note };
    }

    const messages: ChatMsg[] = [];
    if (req.system) messages.push({ role: 'system', content: req.system });
    messages.push(...req.messages);
    const body: any = { model: req.model, messages, temperature, max_tokens: maxTokens };
    if (req.tools?.length) body.tools = req.tools;
    const r = await fetch(joinUrl(baseUrl, '/chat/completions'), {
      method: 'POST',
      headers: { Authorization: `Bearer ${key.secret}`, 'content-type': 'application/json' },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(120000),
    });
    const text = await r.text();
    if (!r.ok) throw new Error(parseError(text, r.status));
    const j = JSON.parse(text);
    const msg = j.choices?.[0]?.message || {};
    const toolCalls = (msg.tool_calls || []).map((tc: any) => {
      const name = tc.function?.name || '';
      if (!allowedTools.has(name)) throw new Error(`Модель запросила незарегистрированный инструмент: ${name}`);
      return { id: tc.id, name, args: safeJson(tc.function?.arguments) };
    });
    const tokensIn = j.usage?.prompt_tokens || 0;
    const tokensOut = j.usage?.completion_tokens || 0;
    addLog({
      ts: Date.now(), provider: resolved.providerId, model: req.model, action: 'chat',
      status: 'ok', latencyMs: Date.now() - started, tokensIn, tokensOut,
    });
    return { content: msg.content || '', toolCalls: toolCalls.length ? toolCalls : undefined, tokensIn, tokensOut, note };
  } catch (e: any) {
    const msg = e?.message || 'Сетевая ошибка провайдера';
    addLog({
      ts: Date.now(), provider: resolved.providerId, model: req.model, action: 'chat',
      status: 'error', latencyMs: Date.now() - started, error: msg,
    });
    throw new Error(msg);
  }
}

function safeJson(s: string): any {
  const value = JSON.parse(s || '{}');
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error('Аргументы tool call должны быть объектом');
  return value;
}

function fallbackToolCall(content: string, allowed: Set<string>): { id: string; name: string; args: any } | null {
  const match = content.trim().match(/^TOOL_CALL:\s*(\{[\s\S]*\})\s*$/);
  if (!match) return null;
  let parsed: any;
  try { parsed = JSON.parse(match[1]); } catch { throw new Error('Некорректный JSON в fallback tool call'); }
  if (!parsed || typeof parsed.name !== 'string' || !parsed.args || typeof parsed.args !== 'object' || Array.isArray(parsed.args)) {
    throw new Error('Fallback tool call должен содержать name и args');
  }
  if (!allowed.has(parsed.name)) throw new Error(`Модель запросила незарегистрированный инструмент: ${parsed.name}`);
  return { id: `fallback-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`, name: parsed.name, args: parsed.args };
}

function fallbackMessages(messages: ChatMsg[]): any[] {
  const out: any[] = [];
  for (const message of messages) {
    if (message.role === 'tool') {
      out.push({ role: 'user', content: `Результат инструмента ${message.name || ''}: ${message.content}` });
    } else if (message.role === 'assistant' && Array.isArray((message as any).tool_calls)) {
      const names = (message as any).tool_calls.map((c: any) => c.function?.name || '').filter(Boolean).join(', ');
      out.push({ role: 'assistant', content: `Запрос инструмента: ${names}` });
    } else if (message.role === 'user' || message.role === 'assistant') {
      out.push({ role: message.role, content: message.content });
    }
  }
  return out;
}

const FALLBACK_INSTRUCTION = 'Если нужно вызвать зарегистрированный инструмент, ответь строго одной строкой: TOOL_CALL:{"name":"имя_инструмента","args":{...}}. Используй только инструменты из списка и не добавляй другой текст.';
function fallbackSystem(req: ChatReq): string {
  if (!req.tools?.length) return req.system || '';
  const tools = req.tools.map((t: any) => ({
    name: t.function?.name,
    description: t.function?.description,
    parameters: t.function?.parameters,
  }));
  return [req.system, `${FALLBACK_INSTRUCTION}\nДоступные инструменты (JSON): ${JSON.stringify(tools)}`]
    .filter(Boolean).join('\n\n');
}

/* ---------- SSE pumps ---------- */
async function pumpOpenAi(
  body: ReadableStream<Uint8Array>,
  res: import('express').Response,
  h: { onDelta: (t: string) => void; onUsage: (i: number, o: number) => void },
): Promise<void> {
  const reader = body.getReader();
  const dec = new TextDecoder();
  let buf = '';
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    buf += dec.decode(value, { stream: true });
    const lines = buf.split('\n');
    buf = lines.pop() || '';
    for (const line of lines) {
      const t = line.trim();
      if (!t.startsWith('data:')) continue;
      const payload = t.slice(5).trim();
      if (payload === '[DONE]') return;
      try {
        const j = JSON.parse(payload);
        const d = j.choices?.[0]?.delta?.content;
        if (d) h.onDelta(d);
        if (j.usage) h.onUsage(j.usage.prompt_tokens || 0, j.usage.completion_tokens || 0);
      } catch {
        /* skip */
      }
    }
  }
}

async function pumpAnthropic(
  body: ReadableStream<Uint8Array>,
  res: import('express').Response,
  h: { onDelta: (t: string) => void; onUsage: (i: number, o: number) => void },
): Promise<void> {
  const reader = body.getReader();
  const dec = new TextDecoder();
  let buf = '';
  let input = 0;
  let output = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    buf += dec.decode(value, { stream: true });
    const lines = buf.split('\n');
    buf = lines.pop() || '';
    for (const line of lines) {
      const t = line.trim();
      if (!t.startsWith('data:')) continue;
      try {
        const j = JSON.parse(t.slice(5).trim());
        if (j.type === 'content_block_delta' && j.delta?.text) h.onDelta(j.delta.text);
        if (j.type === 'message_start') input = j.message?.usage?.input_tokens || 0;
        if (j.type === 'message_delta') output = j.usage?.output_tokens || output;
      } catch {
        /* skip */
      }
    }
  }
  h.onUsage(input, output);
}

async function pumpGenericSse(
  body: ReadableStream<Uint8Array>,
  res: import('express').Response,
  h: { onDelta: (t: string) => void; onJson: (j: any) => void },
): Promise<void> {
  const reader = body.getReader();
  const dec = new TextDecoder();
  let buf = '';
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    buf += dec.decode(value, { stream: true });
    const lines = buf.split('\n');
    buf = lines.pop() || '';
    for (const line of lines) {
      const t = line.trim();
      if (!t.startsWith('data:')) continue;
      try {
        const j = JSON.parse(t.slice(5).trim());
        h.onJson(j);
        const parts = j.candidates?.[0]?.content?.parts || [];
        for (const p of parts) if (p.text) h.onDelta(p.text);
      } catch {
        /* skip */
      }
    }
  }
}
