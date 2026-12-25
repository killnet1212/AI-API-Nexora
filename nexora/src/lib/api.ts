/* Thin JSON API client — all calls relative, dev server proxies /api */

export class ApiError extends Error {
  status: number;
  data: any;
  constructor(status: number, message: string, data?: any) {
    super(message);
    this.status = status;
    this.data = data;
  }
}

async function parse(res: Response) {
  const text = await res.text();
  let data: any = null;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    data = { raw: text };
  }
  if (!res.ok) {
    throw new ApiError(res.status, data?.error || data?.message || `Ошибка ${res.status}`, data);
  }
  return data;
}

export async function apiGet<T = any>(path: string): Promise<T> {
  return parse(await fetch(path));
}

export async function apiSend<T = any>(
  path: string,
  method: 'POST' | 'PUT' | 'PATCH' | 'DELETE',
  body?: any,
  signal?: AbortSignal,
): Promise<T> {
  return parse(
    await fetch(path, {
      method,
      headers: body !== undefined ? { 'Content-Type': 'application/json' } : undefined,
      body: body !== undefined ? JSON.stringify(body) : undefined,
      signal,
    }),
  );
}

export interface StreamHandlers {
  onDelta: (text: string) => void;
  onNote?: (msg: string) => void;
  onUsage?: (u: { tokensIn: number; tokensOut: number }) => void;
  onDone?: () => void;
  onError?: (msg: string) => void;
}

/**
 * Unified SSE stream from POST /api/chat.
 * Events: {delta} | {usage} | {error} | [DONE]
 */
export async function streamChat(
  body: any,
  h: StreamHandlers,
  signal?: AbortSignal,
): Promise<void> {
  let res: Response;
  try {
    res = await fetch('/api/chat', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ...body, stream: true }),
      signal,
    });
  } catch (e: any) {
    if (e?.name === 'AbortError') return;
    h.onError?.('Нет соединения с сервером Nexora');
    return;
  }
  if (!res.ok || !res.body) {
    let msg = `Ошибка ${res.status}`;
    try {
      const j = await res.json();
      msg = j.error || msg;
    } catch {
      /* ignore */
    }
    h.onError?.(msg);
    return;
  }
  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buf = '';
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      buf += decoder.decode(value, { stream: true });
      const parts = buf.split('\n');
      buf = parts.pop() || '';
      for (const line of parts) {
        const t = line.trim();
        if (!t.startsWith('data:')) continue;
        const payload = t.slice(5).trim();
        if (payload === '[DONE]') {
          h.onDone?.();
          return;
        }
        try {
          const j = JSON.parse(payload);
          if (j.delta) h.onDelta(j.delta);
          else if (j.note) h.onNote?.(String(j.note));
          else if (j.usage) h.onUsage?.(j.usage);
          else if (j.error) {
            h.onError?.(j.error);
            return;
          }
        } catch {
          /* skip malformed */
        }
      }
    }
    h.onDone?.();
  } catch (e: any) {
    if (e?.name !== 'AbortError') h.onError?.('Потеря соединения при получении ответа');
  }
}
