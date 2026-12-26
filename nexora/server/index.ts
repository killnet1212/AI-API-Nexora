/* ============================================================
   Nexora AI server — API + (in production) static build
   Run:  tsx server/index.ts        (dev, port 3001)
         tsx server/index.ts --prod  (serves dist/ too)
   ============================================================ */
import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import http from 'node:http';
import { spawn } from 'node:child_process';
import {
  ROOT, WORKSPACE, DATA_DIR,
  readJson, writeJson, uid,
  getKeys, setKeys, getProvidersState, setProvidersState,
  getLogs, addLog, getMcp, setMcp, getPermissions, setPermissions,
  safePath, StoredKey, Permissions,
} from './store';
import {
  allProviders, providerMeta, mergedModels, resolveForModel,
  fetchModelIds, checkKey, chatStream, chatOnce, ChatMsg,
} from './ai';
import {
  listTools, getTool, setToolEnabled, setToolSecret, deleteToolSecret,
  executeTool, getToolHistory, clearToolHistory, getToolMonitoring,
  markToolTest, toolsForAI, ToolError,
} from './tools';

const app = express();
app.use(express.json({ limit: '8mb' }));

const startedAt = Date.now();
const VERSION = '1.0.0';

/* ================= health ================= */
app.get('/api/health', (_req, res) => {
  const keys = getKeys();
  const connected = new Set(keys.map((k) => k.providerId)).size;
  res.json({
    ok: true,
    version: VERSION,
    uptime: Math.floor((Date.now() - startedAt) / 1000),
    keys: keys.length,
    providersConnected: connected,
    live: !!liveState,
  });
});

/* ================= providers ================= */
function providerView(p: ReturnType<typeof allProviders>[number]) {
  const keys = getKeys().filter((k) => k.providerId === p.id);
  const st = getProvidersState();
  const lastErr = keys.find((k) => k.status === 'error');
  const anyOk = keys.some((k) => k.status === 'ok');
  const status: 'ok' | 'error' | 'unknown' | 'none' = (p as any).keyless
    ? 'ok'
    : !keys.length
    ? 'none'
    : anyOk
      ? 'ok'
      : lastErr
        ? 'error'
        : 'unknown';
  const override = st.overrides[p.id]?.baseUrl;
  const keyBase = keys.find((k) => k.baseUrl)?.baseUrl;
  return {
    id: p.id,
    name: p.name,
    site: p.site,
    docs: p.docs,
    baseUrl: override || keyBase || p.baseUrl,
    apiStyle: p.apiStyle,
    keyEnvHint: p.keyEnvHint,
    models: mergedModels(p.id),
    fetched: st.fetched[p.id] || [],
    modelsSource: (p as any).modelsSource,
    popular: (p as any).popular,
    keyless: !!(p as any).keyless,
    custom: !!(p as any).custom,
    favorite: st.favorites.includes(p.id),
    connected: keys.length > 0 || !!(p as any).keyless,
    keys: keys.length,
    status,
    error: lastErr?.error,
  };
}

app.get('/api/providers', (_req, res) => {
  res.json({ providers: allProviders().map(providerView) });
});

app.post('/api/providers', (req, res) => {
  const { name, baseUrl, apiStyle } = req.body || {};
  if (!name || !baseUrl) return res.status(400).json({ error: 'Укажите название и baseUrl' });
  const st = getProvidersState();
  const id = 'custom-' + uid();
  st.custom.push({
    id,
    name: String(name).slice(0, 60),
    baseUrl: String(baseUrl).replace(/\/+$/, ''),
    apiStyle: apiStyle === 'anthropic' || apiStyle === 'gemini' ? apiStyle : 'openai',
    keyEnvHint: '…',
    models: [],
    custom: true,
  });
  setProvidersState(st);
  res.json({ ok: true, id });
});

app.patch('/api/providers/:id', (req, res) => {
  const st = getProvidersState();
  const id = req.params.id;
  const { favorite, baseUrl } = req.body || {};
  if (typeof favorite === 'boolean') {
    st.favorites = favorite
      ? Array.from(new Set([...st.favorites, id]))
      : st.favorites.filter((f) => f !== id);
  }
  if (typeof baseUrl === 'string') {
    st.overrides[id] = { ...st.overrides[id], baseUrl: baseUrl.replace(/\/+$/, '') };
    const c = st.custom.find((x) => x.id === id);
    if (c) c.baseUrl = baseUrl.replace(/\/+$/, '');
  }
  setProvidersState(st);
  res.json({ ok: true });
});

app.delete('/api/providers/:id', (req, res) => {
  const st = getProvidersState();
  const id = req.params.id;
  st.custom = st.custom.filter((c) => c.id !== id);
  st.favorites = st.favorites.filter((f) => f !== id);
  delete st.overrides[id];
  delete st.fetched[id];
  setProvidersState(st);
  setKeys(getKeys().filter((k) => k.providerId !== id));
  res.json({ ok: true });
});

/* ================= keys ================= */
function maskSecret(s: string): string {
  if (!s) return '';
  if (s.length <= 8) return '••••••••';
  return `${s.slice(0, 4)}…${s.slice(-4)}`;
}

function keyView(k: StoredKey) {
  const { secret: _s, ...rest } = k;
  return { ...rest, masked: maskSecret(k.secret) };
}

app.get('/api/keys', (_req, res) => {
  res.json({ keys: getKeys().map(keyView) });
});

app.post('/api/keys', async (req, res) => {
  const { providerId, name, secret, baseUrl, force } = req.body || {};
  if (!providerId || !secret) return res.status(400).json({ error: 'Провайдер и секрет обязательны' });
  const meta = providerMeta(providerId);
  if (!meta) return res.status(400).json({ error: 'Неизвестный провайдер' });

  const candidate: StoredKey = {
    id: uid('k'),
    providerId,
    name: String(name || `${meta.name} key`).slice(0, 60),
    secret: String(secret),
    baseUrl: baseUrl ? String(baseUrl).replace(/\/+$/, '') : undefined,
    createdAt: new Date().toISOString(),
    status: 'unknown',
  };

  const check = await checkKey(candidate);
  if (!check.ok && !force) {
    return res.status(400).json({
      error: check.error || 'Проверка подключения не прошла',
      canForce: true,
    });
  }

  if (check.ok) {
    candidate.status = 'ok';
    candidate.lastCheck = new Date().toISOString();
    if (check.models?.length) {
      const st = getProvidersState();
      st.fetched[providerId] = check.models;
      setProvidersState(st);
    }
  }

  const keys = getKeys();
  if (!keys.some((k) => k.providerId === providerId)) candidate.isDefault = true;
  keys.push(candidate);
  setKeys(keys);
  addLog({ ts: Date.now(), provider: providerId, action: 'key-add', status: check.ok ? 'ok' : 'error', error: check.ok ? undefined : check.error });
  res.json({ ok: true, key: keyView(candidate), models: check.models || [] });
});

app.post('/api/keys/:id/check', async (req, res) => {
  const keys = getKeys();
  const k = keys.find((x) => x.id === req.params.id);
  if (!k) return res.status(404).json({ error: 'Ключ не найден' });
  const check = await checkKey(k);
  k.status = check.ok ? 'ok' : 'error';
  k.lastCheck = new Date().toISOString();
  k.error = check.error;
  setKeys(keys);
  if (check.ok && check.models?.length) {
    const st = getProvidersState();
    st.fetched[k.providerId] = check.models;
    setProvidersState(st);
  }
  addLog({ ts: Date.now(), provider: k.providerId, action: 'key-check', status: check.ok ? 'ok' : 'error', error: check.error });
  res.json({ ok: check.ok, error: check.error, models: check.models || [] });
});

app.patch('/api/keys/:id', (req, res) => {
  const keys = getKeys();
  const k = keys.find((x) => x.id === req.params.id);
  if (!k) return res.status(404).json({ error: 'Ключ не найден' });
  const { isDefault, name } = req.body || {};
  if (typeof isDefault === 'boolean') {
    if (isDefault) keys.forEach((x) => { if (x.providerId === k.providerId) x.isDefault = x.id === k.id; });
    k.isDefault = isDefault;
  }
  if (typeof name === 'string' && name.trim()) k.name = name.trim().slice(0, 60);
  setKeys(keys);
  res.json({ ok: true });
});

app.delete('/api/keys/:id', (req, res) => {
  setKeys(getKeys().filter((k) => k.id !== req.params.id));
  res.json({ ok: true });
});

app.post('/api/providers/check-all', async (_req, res) => {
  const keys = getKeys();
  let ok = 0;
  let fail = 0;
  for (const k of keys) {
    const check = await checkKey(k);
    k.status = check.ok ? 'ok' : 'error';
    k.lastCheck = new Date().toISOString();
    k.error = check.error;
    if (check.ok) {
      ok++;
      if (check.models?.length) {
        const st = getProvidersState();
        st.fetched[k.providerId] = check.models;
        setProvidersState(st);
      }
    } else fail++;
  }
  setKeys(keys);
  addLog({ ts: Date.now(), action: 'check-all', status: fail ? 'error' : 'ok', error: fail ? `${fail} ключ(ей) с ошибкой` : undefined });
  res.json({ ok: true, checked: keys.length, okCount: ok, failCount: fail });
});

/* ================= registered external tools ================= */
function sendToolError(res: express.Response, e: any): void {
  const err = e instanceof ToolError ? e : new ToolError(500, 'Внутренняя ошибка инструмента');
  if (err.retryAfter) res.setHeader('Retry-After', String(Math.ceil(err.retryAfter)));
  res.status(err.status).json({ error: err.message, retryAfter: err.retryAfter });
}

app.get('/api/tools', (_req, res) => {
  res.json({ tools: listTools(), total: listTools().length });
});
app.get('/api/tools/ai', (_req, res) => {
  res.json({ tools: toolsForAI() });
});
app.get('/api/tools/history', (req, res) => {
  res.json({ rows: getToolHistory(Number(req.query.limit || 100)) });
});
app.get('/api/tools/monitoring', (_req, res) => {
  res.json(getToolMonitoring());
});
app.post('/api/tools/history/clear', (_req, res) => {
  clearToolHistory();
  res.json({ ok: true });
});
app.get('/api/tools/:id', (req, res) => {
  const tool = getTool(req.params.id);
  if (!tool) return res.status(404).json({ error: 'Инструмент не найден' });
  res.json({ tool });
});
app.patch('/api/tools/:id', (req, res) => {
  try {
    if (typeof req.body?.enabled !== 'boolean') return res.status(400).json({ error: 'enabled должен быть boolean' });
    setToolEnabled(req.params.id, req.body.enabled);
    res.json({ ok: true });
  } catch (e) { sendToolError(res, e); }
});
app.post('/api/tools/:id/key', (req, res) => {
  try {
    const result = setToolSecret(req.params.id, String(req.body?.secret || ''));
    res.json({ ok: true, hasKey: true, ...result });
  } catch (e) { sendToolError(res, e); }
});
app.delete('/api/tools/:id/key', (req, res) => {
  try {
    deleteToolSecret(req.params.id);
    res.json({ ok: true, hasKey: false });
  } catch (e) { sendToolError(res, e); }
});

async function runRegisteredTool(req: express.Request, res: express.Response): Promise<void> {
  const controller = new AbortController();
  let finished = false;
  req.on('aborted', () => controller.abort());
  res.on('finish', () => { finished = true; });
  res.on('close', () => { if (!finished) controller.abort(); });
  try {
    const result = await executeTool(req.params.id, req.body?.args ?? {}, controller.signal);
    markToolTest(req.params.id, true, 200);
    res.json({ ok: true, ...result });
  } catch (e: any) {
    const status = e instanceof ToolError ? e.status : 500;
    markToolTest(req.params.id, false, status);
    sendToolError(res, e);
  }
}
app.post('/api/tools/:id/run', runRegisteredTool);
app.post('/api/tools/:id/test', runRegisteredTool);

/* ================= model catalog ================= */
app.get('/api/models', (_req, res) => {
  const keys = getKeys();
  const connectedIds = Array.from(new Set(keys.map((k) => k.providerId)));
  const all = allProviders();
  res.json({
    connected: connectedIds
      .map((pid) => {
        const meta = all.find((p) => p.id === pid);
        return meta ? { providerId: pid, name: meta.name, models: mergedModels(pid) } : null;
      })
      .filter(Boolean),
    catalog: all
      .filter((p) => !connectedIds.includes(p.id) && (p.models || []).length)
      .map((p) => ({ providerId: p.id, name: p.name, models: p.models, keyless: !!(p as any).keyless })),
  });
});

app.post('/api/models/manual', (req, res) => {
  const { providerId, model } = req.body || {};
  if (!providerId || !model) return res.status(400).json({ error: 'Провайдер и модель обязательны' });
  const st = getProvidersState();
  const list = st.fetched[providerId] || [];
  const id = String(model).trim().slice(0, 120);
  if (!list.includes(id)) {
    st.fetched[providerId] = [id, ...list];
    setProvidersState(st);
  }
  const c = st.custom.find((x) => x.id === providerId);
  if (c) {
    c.models = Array.from(new Set([...(c.models || []), id]));
    setProvidersState(st);
  }
  res.json({ ok: true });
});

app.delete('/api/models/manual', (req, res) => {
  const { providerId, model } = req.body || {};
  if (!providerId || !model) return res.status(400).json({ error: 'Провайдер и модель обязательны' });
  const st = getProvidersState();
  st.fetched[providerId] = (st.fetched[providerId] || []).filter((m) => m !== model);
  const c = st.custom.find((x) => x.id === providerId);
  if (c) c.models = (c.models || []).filter((m) => m !== model);
  setProvidersState(st);
  res.json({ ok: true });
});

/* ================= chat ================= */
const LOCAL_AGENT_TOOL_NAMES = new Set(['list_files', 'read_file', 'write_file', 'run_command', 'search_memory', 'finish']);
function safeChatTools(input: unknown): any[] | undefined {
  if (!Array.isArray(input)) return undefined;
  const external = new Map(toolsForAI().map((t: any) => [t.function?.name, t]));
  return input
    .filter((t: any) => {
      const name = t?.function?.name;
      return typeof name === 'string' && (LOCAL_AGENT_TOOL_NAMES.has(name) || external.has(name));
    })
    .map((t: any) => external.get(t.function.name) || t);
}

app.post('/api/chat', async (req, res) => {
  const body = req.body || {};
  if (!body.model) return res.status(400).json({ error: 'Не указана модель' });
  if (!Array.isArray(body.messages) || !body.messages.length)
    return res.status(400).json({ error: 'Нет сообщений' });

  if (body.stream) {
    await chatStream(
      {
        model: String(body.model),
        messages: body.messages as ChatMsg[],
        system: body.system ? String(body.system) : undefined,
        temperature: Number(body.temperature ?? 0.7),
        maxTokens: Number(body.maxTokens ?? 2048),
        providerId: body.providerId ? String(body.providerId) : undefined,
        tools: safeChatTools(body.tools),
        stream: true,
      },
      res,
      req,
    );
    return;
  }

  try {
    const result = await chatOnce({
      model: String(body.model),
      messages: body.messages as ChatMsg[],
      system: body.system ? String(body.system) : undefined,
      temperature: Number(body.temperature ?? 0.7),
      maxTokens: Number(body.maxTokens ?? 2048),
      providerId: body.providerId ? String(body.providerId) : undefined,
      tools: safeChatTools(body.tools),
    });
    res.json(result);
  } catch (e: any) {
    res.status(502).json({ error: e?.message || 'Ошибка провайдера' });
  }
});

/* ================= stats & logs ================= */
app.get('/api/stats', (_req, res) => {
  const logs = getLogs();
  const byModelMap = new Map<string, { model: string; count: number; tokensIn: number; tokensOut: number }>();
  const byProviderMap = new Map<string, { provider: string; count: number }>();
  let tokensIn = 0;
  let tokensOut = 0;
  let errors = 0;
  for (const l of logs) {
    if (l.status === 'error') errors++;
    tokensIn += l.tokensIn || 0;
    tokensOut += l.tokensOut || 0;
    if (l.model) {
      const row = byModelMap.get(l.model) || { model: l.model, count: 0, tokensIn: 0, tokensOut: 0 };
      row.count++;
      row.tokensIn += l.tokensIn || 0;
      row.tokensOut += l.tokensOut || 0;
      byModelMap.set(l.model, row);
    }
    if (l.provider) {
      const row = byProviderMap.get(l.provider) || { provider: l.provider, count: 0 };
      row.count++;
      byProviderMap.set(l.provider, row);
    }
  }
  res.json({
    requests: logs.length,
    errors,
    tokensIn,
    tokensOut,
    byModel: [...byModelMap.values()].sort((a, b) => b.count - a.count),
    byProvider: [...byProviderMap.values()].sort((a, b) => b.count - a.count),
  });
});

app.get('/api/logs', (req, res) => {
  const limit = Math.min(Number(req.query.limit || 100), 600);
  res.json({ rows: getLogs().slice(0, limit) });
});

/* ================= file system ================= */
const IGNORE_DIRS = new Set(['node_modules', '.git', 'dist', '.cache', '__pycache__']);

function walk(dir: string, rel: string, depth: number): any[] {
  if (depth > 6) return [];
  let entries: fs.Dirent[];
  try {
    entries = fs.readdirSync(dir, { withFileTypes: true });
  } catch {
    return [];
  }
  return entries
    .filter((e) => !IGNORE_DIRS.has(e.name))
    .sort((a, b) => {
      if (a.isDirectory() !== b.isDirectory()) return a.isDirectory() ? -1 : 1;
      return a.name.localeCompare(b.name);
    })
    .map((e) => {
      const childRel = rel ? `${rel}/${e.name}` : e.name;
      if (e.isDirectory()) {
        return { name: e.name, path: childRel, type: 'dir', children: walk(path.join(dir, e.name), childRel, depth + 1) };
      }
      return { name: e.name, path: childRel, type: 'file' };
    });
}

app.get('/api/fs/tree', (_req, res) => {
  res.json({ tree: walk(WORKSPACE, '', 0) });
});

app.get('/api/fs/recent', (_req, res) => {
  const rows: { name: string; path: string; mtime: number }[] = [];
  const scan = (dir: string, rel: string, depth: number) => {
    if (depth > 4 || rows.length > 60) return;
    let entries: fs.Dirent[];
    try {
      entries = fs.readdirSync(dir, { withFileTypes: true });
    } catch {
      return;
    }
    for (const e of entries) {
      if (IGNORE_DIRS.has(e.name)) continue;
      const childRel = rel ? `${rel}/${e.name}` : e.name;
      const abs = path.join(dir, e.name);
      if (e.isDirectory()) scan(abs, childRel, depth + 1);
      else {
        try {
          const st = fs.statSync(abs);
          rows.push({ name: e.name, path: childRel, mtime: st.mtimeMs });
        } catch { /* ignore */ }
      }
    }
  };
  scan(WORKSPACE, '', 0);
  rows.sort((a, b) => b.mtime - a.mtime);
  res.json({ rows: rows.slice(0, 6) });
});

app.get('/api/fs/file', (req, res) => {
  try {
    const abs = safePath(String(req.query.path || ''));
    if (!fs.existsSync(abs) || !fs.statSync(abs).isFile())
      return res.status(404).json({ error: 'Файл не найден' });
    const content = fs.readFileSync(abs, 'utf8');
    res.json({ path: req.query.path, content, mtime: fs.statSync(abs).mtimeMs });
  } catch (e: any) {
    res.status(400).json({ error: e.message });
  }
});

function guardWrite(res: express.Response): boolean {
  const p = getPermissions();
  if (p.fsWrite === 'deny') {
    res.status(403).json({ error: 'Запись файлов запрещена в Центре безопасности' });
    return false;
  }
  return true;
}

app.put('/api/fs/file', (req, res) => {
  if (!guardWrite(res)) return;
  const { path: rel, content } = req.body || {};
  try {
    const abs = safePath(String(rel || ''));
    fs.mkdirSync(path.dirname(abs), { recursive: true });
    fs.writeFileSync(abs, String(content ?? ''), 'utf8');
    res.json({ ok: true, mtime: fs.statSync(abs).mtimeMs });
  } catch (e: any) {
    res.status(400).json({ error: e.message });
  }
});

app.post('/api/fs/mkdir', (req, res) => {
  if (!guardWrite(res)) return;
  try {
    const abs = safePath(String(req.body?.path || ''));
    fs.mkdirSync(abs, { recursive: true });
    res.json({ ok: true });
  } catch (e: any) {
    res.status(400).json({ error: e.message });
  }
});

app.post('/api/fs/mv', (req, res) => {
  if (!guardWrite(res)) return;
  try {
    const from = safePath(String(req.body?.from || ''));
    const to = safePath(String(req.body?.to || ''));
    fs.mkdirSync(path.dirname(to), { recursive: true });
    fs.renameSync(from, to);
    res.json({ ok: true });
  } catch (e: any) {
    res.status(400).json({ error: e.message });
  }
});

app.post('/api/fs/rm', (req, res) => {
  if (!guardWrite(res)) return;
  try {
    const abs = safePath(String(req.body?.path || ''));
    if (abs === WORKSPACE) return res.status(400).json({ error: 'Нельзя удалить рабочую область' });
    fs.rmSync(abs, { recursive: true, force: true });
    res.json({ ok: true });
  } catch (e: any) {
    res.status(400).json({ error: e.message });
  }
});

/* ================= exec (terminal) ================= */
app.post('/api/exec', (req, res) => {
  const perms = getPermissions();
  if (perms.exec === 'deny') {
    return res.status(403).json({ error: 'Выполнение команд запрещено в Центре безопасности' });
  }
  const cmd = String(req.body?.cmd || '').trim();
  if (!cmd) return res.status(400).json({ error: 'Пустая команда' });
  if (cmd.length > 500) return res.status(400).json({ error: 'Команда слишком длинная' });

  const started = Date.now();
  const child = spawn(cmd, {
    cwd: WORKSPACE,
    shell: true,
    env: { ...process.env, FORCE_COLOR: '0' },
  });
  let stdout = '';
  let stderr = '';
  const cap = (s: string, cur: string) => (cur.length > 60_000 ? cur : cur + s);
  child.stdout.on('data', (d) => (stdout = cap(String(d), stdout)));
  child.stderr.on('data', (d) => (stderr = cap(String(d), stderr)));
  const timer = setTimeout(() => {
    try {
      child.kill('SIGKILL');
    } catch { /* ignore */ }
  }, 25000);
  child.on('close', (code) => {
    clearTimeout(timer);
    addLog({
      ts: Date.now(), action: 'exec', status: code === 0 ? 'ok' : 'error',
      latencyMs: Date.now() - started, error: code === 0 ? undefined : `exit ${code}: ${stderr.slice(0, 200)}`,
    });
    res.json({ stdout, stderr, code, ms: Date.now() - started });
  });
  child.on('error', (e) => {
    clearTimeout(timer);
    res.status(500).json({ error: e.message });
  });
});

/* ================= live server ================= */
interface LiveState {
  server: http.Server;
  port: number;
  startedAt: number;
  logs: { t: number; url: string; status: number }[];
}
let liveState: LiveState | null = null;

function startLiveServer(port: number): Promise<{ server: http.Server; port: number }> {
  return new Promise((resolve, reject) => {
    const srv = express();
    srv.use((r, s, next) => {
      s.on('finish', () => {
        liveState?.logs.unshift({ t: Date.now(), url: r.originalUrl, status: s.statusCode });
        if (liveState && liveState.logs.length > 200) liveState.logs.length = 200;
      });
      next();
    });
    srv.use(express.static(WORKSPACE, { index: 'index.html', maxAge: 0 }));
    srv.use((_, s) => {
      const idx = path.join(WORKSPACE, 'index.html');
      if (fs.existsSync(idx)) s.sendFile(idx);
      else
        s
          .status(404)
          .type('text')
          .send(
            '404 — в корне workspace нет index.html. Откройте проект по подпапке, например: /AI-Website/index.html',
          );
    });

    const server = http.createServer(srv);
    server.once('error', (e: any) => reject(e));
    server.listen(port, '0.0.0.0', () => resolve({ server, port }));
  });
}

app.post('/api/live/start', async (req, res) => {
  const requested = Number(req.body?.port || 4173);
  if (requested < 1024 || requested > 65535) return res.status(400).json({ error: 'Некорректный порт' });

  /* Stop any stale instance first (await close — port may still be held briefly). */
  if (liveState) {
    const old = liveState;
    liveState = null;
    try {
      await new Promise<void>((resolve) => old.server.close(() => resolve()));
    } catch {
      /* ignore */
    }
  }

  /* Try the requested port, then the next ones (best-effort auto-pick). */
  const attempts = [requested, 4173, 4174, 8080, 8081, 5500, 6500];
  const seen = new Set<number>();
  let started: { server: http.Server; port: number } | null = null;
  let lastError: any = null;
  for (const port of attempts) {
    if (seen.has(port)) continue;
    seen.add(port);
    try {
      started = await startLiveServer(port);
      break;
    } catch (e: any) {
      lastError = e;
    }
  }

  if (!started) {
    return res.status(500).json({ error: `Live Server недоступен: ${lastError?.message || 'порт занят'}` });
  }

  liveState = { server: started.server, port: started.port, startedAt: Date.now(), logs: [] };
  addLog({ ts: Date.now(), action: 'live-start', status: 'ok' });
  res.json({ ok: true, port: started.port, requested });
});

app.post('/api/live/stop', (_req, res) => {
  if (!liveState) return res.json({ ok: true, stopped: false });
  liveState.server.close();
  addLog({ ts: Date.now(), action: 'live-stop', status: 'ok' });
  liveState = null;
  res.json({ ok: true, stopped: true });
});

app.get('/api/live/status', (_req, res) => {
  res.json({
    running: !!liveState,
    port: liveState?.port,
    startedAt: liveState?.startedAt,
    logs: liveState?.logs.slice(0, 60) || [],
  });
});

/* ================= news (real RSS) ================= */
interface NewsCache { ts: number; items: any[]; errors: string[] }

const NEWS_FEEDS: { url: string; source: string }[] = [
  { url: 'https://hnrss.org/newest?q=AI&points=80', source: 'Hacker News' },
  { url: 'https://techcrunch.com/category/artificial-intelligence/feed/', source: 'TechCrunch' },
  { url: 'https://blog.google/technology/ai/rss/', source: 'Google AI' },
  { url: 'https://openai.com/news/rss.xml', source: 'OpenAI' },
  { url: 'https://arstechnica.com/ai/feed/', source: 'Ars Technica' },
];

async function fetchFeed(feed: { url: string; source: string }): Promise<any[]> {
  const r = await fetch(feed.url, {
    headers: { 'User-Agent': 'NexoraAI/1.0 (+news aggregator)' },
    signal: AbortSignal.timeout(9000),
  });
  if (!r.ok) throw new Error(`${feed.source}: ${r.status}`);
  const xml = await r.text();
  const items: any[] = [];
  const re = /<item[\s\S]*?<\/item>/gi;
  const stripTags = (s: string) => s.replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim();
  let m: RegExpExecArray | null;
  while ((m = re.exec(xml)) && items.length < 8) {
    const block = m[0];
    const title = (block.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1] || '').replace(/^\s*<!\[CDATA\[|\]\]>\s*$/g, '');
    const link = (block.match(/<link[^>]*>([\s\S]*?)<\/link>/i)?.[1] || '').replace(/^\s*<!\[CDATA\[|\]\]>\s*$/g, '').trim();
    const descRaw = block.match(/<description[^>]*>([\s\S]*?)<\/description>/i)?.[1] || '';
    const pub = block.match(/<pubDate[^>]*>([\s\S]*?)<\/pubDate>/i)?.[1] || '';
    /* Extract a thumbnail: media:content/enclosure URL, then first image inside description */
    const media =
      block.match(/<media:content[^>]*\surl="([^"]+)"/i)?.[1] ||
      block.match(/<media\:content[^>]*\surl="([^"]+)"/i)?.[1] ||
      block.match(/<media:thumbnail[^>]*\surl="([^"]+)"/i)?.[1] ||
      block.match(/<media\:thumbnail[^>]*\surl="([^"]+)"/i)?.[1] ||
      block.match(/<enclosure[^>]*\surl="([^"]+)"[^>]*>/i)?.[1] ||
      block.match(/<itunes:image[^>]*\shref="([^"]+)"/i)?.[1] ||
      '';
    const descRawClean = descRaw.replace(/<!\[CDATA\[|\]\]>/g, '');
    const desc = descRawClean.replace(/<[^>]+>/g, ' ');
    // feeds often HTML-encode the description — decode once so <img> matches
    const descDecoded = descRawClean
      .replace(/&lt;/gi, '<')
      .replace(/&gt;/gi, '>')
      .replace(/&quot;/gi, '"')
      .replace(/&#0?39;|&apos;/gi, "'");
    const htmlImg = (descDecoded.match(/<img[^>]+(?:src|data-src|data-type)=["']([^"']+)["']/i) || [])[1] || '';
    const imgHit = (desc.match(/https?:\/\/[^\s"'<>)]+\.(?:jpg|jpeg|png|webp|gif|avif)(?:\?[^\s"'<>)]*)?/i) || [])[0] || '';
    const image = (media || htmlImg || imgHit).trim();
    if (!title || !link) continue;
    items.push({
      title: stripTags(title).slice(0, 160),
      url: link.trim(),
      source: feed.source,
      ts: pub ? Date.parse(pub) || Date.now() : Date.now(),
      summary: stripTags(descRaw).slice(0, 220),
      image: image || undefined,
    });
  }
  return items;
}

app.get('/api/news', async (_req, res) => {
  const cache = readJson<NewsCache>('news-cache.json', { ts: 0, items: [], errors: [] });
  if (Date.now() - cache.ts < 15 * 60_000 && cache.items.length) {
    return res.json({ items: cache.items, cached: true, errors: cache.errors });
  }
  const results = await Promise.allSettled(NEWS_FEEDS.map(fetchFeed));
  const items: any[] = [];
  const errors: string[] = [];
  results.forEach((r, i) => {
    if (r.status === 'fulfilled') items.push(...r.value);
    else errors.push(`${NEWS_FEEDS[i].source}: источник недоступен`);
  });
  items.sort((a, b) => b.ts - a.ts);
  const top = items.slice(0, 30);
  if (top.length) writeJson('news-cache.json', { ts: Date.now(), items: top, errors });
  res.json({ items: top, cached: false, errors });
});

/* ================= news image proxy ================= */
// Browser <img src> requests from third-party hosts get blocked by hotlink
// protection / referer checks — proxy the bytes through the backend instead.
const newsImageCache = new Map<string, { buf: Buffer; type: string; ts: number }>();
const NEWS_IMG_MAX = 6 * 1024 * 1024;

function isSafeImageUrl(raw: string): boolean {
  try {
    const u = new URL(raw);
    if (u.protocol !== 'http:' && u.protocol !== 'https:') return false;
    const host = u.hostname.toLowerCase();
    if (host === 'localhost' || host === '127.0.0.1' || host === '0.0.0.0') return false;
    if (/^\d{1,3}(\.\d{1,3}){3}$/.test(host)) return false; // block private IP literals
    return true;
  } catch {
    return false;
  }
}

app.get('/api/news/image', async (req, res) => {
  const u = typeof req.query.u === 'string' ? req.query.u : '';
  if (!isSafeImageUrl(u)) return res.status(400).end();
  const hit = newsImageCache.get(u);
  if (hit && Date.now() - hit.ts < 24 * 3600_000) {
    res.setHeader('Content-Type', hit.type);
    res.setHeader('Cache-Control', 'public, max-age=86400, immutable');
    return res.send(hit.buf);
  }
  try {
    const r = await fetch(u, {
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) NexoraNews/1.0',
        'Accept': 'image/avif,image/webp,image/apng,image/*,*/*;q=0.8',
        'Accept-Language': 'en-US,en;q=0.9',
      },
      signal: AbortSignal.timeout(8000),
      redirect: 'follow',
    });
    if (!r.ok) return res.status(404).end();
    const type = (r.headers.get('content-type') || '').split(';')[0].toLowerCase();
    if (!type.startsWith('image/')) return res.status(404).end();
    const len = Number(r.headers.get('content-length') || 0);
    if (len && len > NEWS_IMG_MAX) return res.status(404).end();
    const buf = Buffer.from(await r.arrayBuffer());
    if (!buf.length || buf.length > NEWS_IMG_MAX) return res.status(404).end();
    newsImageCache.set(u, { buf, type, ts: Date.now() });
    if (newsImageCache.size > 300) {
      // evict oldest
      const oldest = [...newsImageCache.entries()].sort((a, b) => a[1].ts - b[1].ts)[0];
      if (oldest) newsImageCache.delete(oldest[0]);
    }
    res.setHeader('Content-Type', type);
    res.setHeader('Cache-Control', 'public, max-age=86400, immutable');
    res.send(buf);
  } catch {
    res.status(404).end();
  }
});

/* ================= MCP ================= */
app.get('/api/mcp', (_req, res) => res.json({ rows: getMcp() }));

app.post('/api/mcp', (req, res) => {
  const { name, transport, command, url } = req.body || {};
  if (!name || !transport) return res.status(400).json({ error: 'Название и транспорт обязательны' });
  if (transport === 'http' && !url) return res.status(400).json({ error: 'Укажите URL' });
  if (transport === 'stdio' && !command) return res.status(400).json({ error: 'Укажите команду' });
  const rows = getMcp();
  rows.push({
    id: uid('m'),
    name: String(name).slice(0, 60),
    transport: transport === 'stdio' ? 'stdio' : 'http',
    command: command ? String(command) : undefined,
    url: url ? String(url) : undefined,
    status: 'unknown',
  });
  setMcp(rows);
  res.json({ ok: true, rows });
});

app.delete('/api/mcp/:id', (req, res) => {
  setMcp(getMcp().filter((r) => r.id !== req.params.id));
  res.json({ ok: true });
});

app.post('/api/mcp/:id/test', async (req, res) => {
  const rows = getMcp();
  const row = rows.find((r) => r.id === req.params.id);
  if (!row) return res.status(404).json({ error: 'Сервер не найден' });
  row.lastCheck = new Date().toISOString();
  try {
    if (row.transport === 'http') {
      const r = await fetch(row.url!, {
        method: 'POST',
        headers: { 'content-type': 'application/json', accept: 'application/json, text/event-stream' },
        body: JSON.stringify({
          jsonrpc: '2.0', id: 1, method: 'initialize',
          params: { protocolVersion: '2024-11-05', capabilities: {}, clientInfo: { name: 'nexora', version: VERSION } },
        }),
        signal: AbortSignal.timeout(6000),
      });
      row.status = r.ok || r.status < 500 ? 'up' : 'down';
      row.error = r.ok ? undefined : `HTTP ${r.status}`;
    } else {
      const bin = (row.command || '').split(/\s+/)[0];
      const checker = process.platform === 'win32' ? 'where' : 'which';
      const ok = await new Promise<boolean>((resolve) => {
        const c = spawn(checker, [bin]);
        c.on('close', (code) => resolve(code === 0));
        c.on('error', () => resolve(false));
      });
      row.status = ok ? 'up' : 'down';
      row.error = ok ? undefined : `Команда «${bin}» не найдена в PATH`;
    }
  } catch (e: any) {
    row.status = 'down';
    row.error = e?.message || 'Недоступен';
  }
  setMcp(rows);
  res.json({ ok: true, row });
});

/* ================= benchmark (real API calls) ================= */
app.post('/api/benchmark', async (req, res) => {
  const { model, prompt, runs } = req.body || {};
  if (!model) return res.status(400).json({ error: 'Укажите модель' });
  const n = Math.min(Math.max(Number(runs) || 3, 1), 8);
  const text = String(prompt || 'Ответь одним словом: ок');
  const rows: any[] = [];
  for (let i = 0; i < n; i++) {
    const t0 = Date.now();
    try {
      const r = await chatOnce({
        model: String(model),
        messages: [{ role: 'user', content: text }],
        maxTokens: 300,
        temperature: 0,
      });
      rows.push({
        i: i + 1, ok: true, ms: Date.now() - t0,
        tokensOut: r.tokensOut, tokensIn: r.tokensIn,
        chars: r.content.length, sample: r.content.slice(0, 80),
      });
    } catch (e: any) {
      rows.push({ i: i + 1, ok: false, ms: Date.now() - t0, error: e?.message || 'ошибка' });
      break;
    }
  }
  const oks = rows.filter((r) => r.ok);
  addLog({
    ts: Date.now(), model: String(model), action: 'benchmark',
    status: oks.length ? 'ok' : 'error',
    latencyMs: oks.length ? Math.round(oks.reduce((a, r) => a + r.ms, 0) / oks.length) : undefined,
    error: oks.length ? undefined : rows[0]?.error,
  });
  res.json({
    rows,
    avgMs: oks.length ? Math.round(oks.reduce((a, r) => a + r.ms, 0) / oks.length) : null,
    avgTokPerSec: oks.length
      ? +(oks.reduce((a, r) => a + (r.tokensOut || 0) / (r.ms / 1000), 0) / oks.length).toFixed(1)
      : null,
  });
});

/* ================= permissions ================= */
app.get('/api/permissions', (_req, res) => res.json({ permissions: getPermissions() }));
app.put('/api/permissions', (req, res) => {
  const p = req.body?.permissions;
  if (!p) return res.status(400).json({ error: 'Нет данных' });
  const valid = (v: any) => v === 'allow' || v === 'confirm' || v === 'deny';
  if (!valid(p.exec) || !valid(p.agentExec) || !valid(p.fsWrite))
    return res.status(400).json({ error: 'Недопустимое значение' });
  setPermissions(p as Permissions);
  res.json({ ok: true });
});

/* ================= export / import / clear ================= */
app.get('/api/export', (_req, res) => {
  res.json({
    nexoraExport: VERSION,
    ts: Date.now(),
    keys: getKeys(),
    providers: getProvidersState(),
    logs: getLogs(),
    mcp: getMcp(),
    permissions: getPermissions(),
  });
});

app.post('/api/import', (req, res) => {
  const b = req.body;
  if (!b || typeof b !== 'object') return res.status(400).json({ error: 'Некорректный файл' });
  try {
    if (Array.isArray(b.keys)) setKeys(b.keys);
    if (b.providers && typeof b.providers === 'object') setProvidersState(b.providers);
    if (Array.isArray(b.logs)) writeJson('logs.json', b.logs.slice(0, 600));
    if (Array.isArray(b.mcp)) setMcp(b.mcp);
    if (b.permissions) setPermissions(b.permissions);
    res.json({ ok: true });
  } catch (e: any) {
    res.status(400).json({ error: e.message });
  }
});

app.post('/api/clear', (req, res) => {
  const { keys, logs, mcp, providers, all } = req.body || {};
  if (all || keys) setKeys([]);
  if (all || logs) writeJson('logs.json', []);
  if (all || mcp) setMcp([]);
  if (all || providers) setProvidersState({ custom: [], favorites: [], fetched: {}, overrides: {} });
  res.json({ ok: true });
});

/* ================= production static ================= */
const isProd = process.argv.includes('--prod');
if (isProd) {
  const dist = path.join(ROOT, 'dist');
  if (fs.existsSync(dist)) {
    app.use(express.static(dist));
    app.get(/^(?!\/api).*/, (_req, res) => res.sendFile(path.join(dist, 'index.html')));
  } else {
    console.error('[nexora] dist/ не найден — выполните npm run build');
  }
}

const PORT = Number(process.env.PORT || 3001);
app.listen(PORT, '0.0.0.0', () => {
  console.log(`[nexora] server → http://0.0.0.0:${PORT} ${isProd ? '(prod)' : '(dev)'}`);
  console.log(`[nexora] workspace → ${WORKSPACE}`);
  console.log(`[nexora] data → ${DATA_DIR}`);
});
