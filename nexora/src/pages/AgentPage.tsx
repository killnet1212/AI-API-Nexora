import { useCallback, useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Bot, ChevronDown, Plus, Trash2, Send, Sparkles, Square, Wrench, Check, X,
  AlertTriangle, FolderTree, FileText, Terminal, Brain, Flag, MessageSquare,
} from 'lucide-react';
import ModelPicker from '../components/chat/ModelPicker';
import { Logo3D, LogoMark } from '../components/logo/NexoraLogo';
import { useChats, useLibrary, useUi } from '../lib/store';
import { apiGet, apiSend, streamChat } from '../lib/api';
import { mdToHtml } from '../lib/md';
import { PROVIDERS, guessProviderByModel } from '../lib/providers';
import { invalidateModels } from '../components/chat/ModelPicker';

type Mode = 'normal' | 'command';

const AGENT_TOOLS = [
  {
    type: 'function',
    function: {
      name: 'list_files',
      description: 'Показать файлы рабочей области Nexora',
      parameters: { type: 'object', properties: { path: { type: 'string', description: 'Подкаталог, необязательно' } } },
    },
  },
  {
    type: 'function',
    function: {
      name: 'read_file',
      description: 'Прочитать файл рабочей области',
      parameters: {
        type: 'object',
        properties: { path: { type: 'string', description: 'Путь к файлу от корня workspace' } },
        required: ['path'],
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'write_file',
      description: 'Создать или перезаписать файл в рабочей области',
      parameters: {
        type: 'object',
        properties: {
          path: { type: 'string' },
          content: { type: 'string', description: 'Полное содержимое файла' },
        },
        required: ['path', 'content'],
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'run_command',
      description: 'Выполнить shell-команду в рабочей области (требует разрешения)',
      parameters: { type: 'object', properties: { cmd: { type: 'string' } }, required: ['cmd'] },
    },
  },
  {
    type: 'function',
    function: {
      name: 'search_memory',
      description: 'Поиск по памяти пользователя',
      parameters: { type: 'object', properties: { query: { type: 'string' } }, required: ['query'] },
    },
  },
  {
    type: 'function',
    function: {
      name: 'finish',
      description: 'Завершить задачу с итоговым ответом пользователю',
      parameters: { type: 'object', properties: { summary: { type: 'string', description: 'Итог для пользователя' } }, required: ['summary'] },
    },
  },
];

interface Step {
  id: string;
  tool: string;
  args: any;
  result?: string;
  status: 'running' | 'ok' | 'error' | 'pending';
}

export default function AgentPage() {
  const nav = useNavigate();
  const { threads, createThread, removeThread, setActive, defaultModel, setDefaultModel } = useChats();
  const memory = useLibrary((s) => s.memory);
  const toast = useUi((s) => s.toast);

  const agentThreads = threads.filter((t) => t.mode === 'agent');
  const thread = agentThreads.find((t) => t.id === useChats.getState().activeId) || agentThreads[0] || null;

  const [mode, setMode] = useState<Mode>('normal');
  const [model, setModel] = useState(defaultModel);
  const [draft, setDraft] = useState('');
  const [busy, setBusy] = useState(false);
  const [steps, setSteps] = useState<Step[]>([]);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [pendingCmd, setPendingCmd] = useState<{ cmd: string; id: string } | null>(null);
  const [externalTools, setExternalTools] = useState<any[]>([]);

  const scrollRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const pendResolve = useRef<((ok: boolean) => void) | null>(null);

  useEffect(() => {
    invalidateModels();
    apiGet<{ tools: any[] }>('/api/tools/ai')
      .then((r) => setExternalTools(Array.isArray(r.tools) ? r.tools : []))
      .catch(() => setExternalTools([]));
  }, []);

  useEffect(() => {
    scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight, behavior: 'smooth' });
  }, [thread?.messages.length, busy, steps.length]);

  const addMsg = (m: { id: string; role: 'user' | 'assistant'; content: string; error?: boolean }) => {
    if (!thread) return;
    useChats.getState().addMessage(thread.id, { ...m, ts: Date.now() });
  };

  const ensureThread = (title?: string): string => {
    if (thread) return thread.id;
    const id = createThread(model, title);
    useChats.setState((s) => ({
      threads: s.threads.map((t) => (t.id === id ? { ...t, mode: 'agent' } : t)),
      activeId: id,
    }));
    return id;
  };

  const switchThread = (id: string) => {
    useChats.setState({ activeId: id });
    setHistoryOpen(false);
  };

  const newThread = () => {
    const id = createThread(model, 'Новая задача');
    useChats.setState((s) => ({
      threads: s.threads.map((t) => (t.id === id ? { ...t, mode: 'agent' } : t)),
      activeId: id,
    }));
    setSteps([]);
    setDraft('');
    inputRef.current?.focus();
  };

  const providerStyle = (() => {
    const pid = guessProviderByModel(model);
    return PROVIDERS.find((p) => p.id === pid)?.apiStyle || 'openai';
  })();

  /* ---------- tool execution ---------- */
  const execTool = async (name: string, args: any): Promise<string> => {
    switch (name) {
      case 'list_files': {
        const r = await apiGet<{ tree: any[] }>('/api/fs/tree');
        const flatten = (nodes: any[], prefix = ''): string[] =>
          nodes.flatMap((n) => [prefix + n.path, ...(n.children ? flatten(n.children, '') : [])]);
        const all = flatten(r.tree);
        return JSON.stringify({ files: all.slice(0, 60), total: all.length });
      }
      case 'read_file': {
        const r = await apiGet<{ content: string }>(`/api/fs/file?path=${encodeURIComponent(args.path)}`);
        return r.content.slice(0, 8000);
      }
      case 'write_file': {
        const perms = await apiGet<{ permissions: { fsWrite: string } }>('/api/permissions').catch(() => ({ permissions: { fsWrite: 'allow' } } as any));
        if (perms.permissions.fsWrite === 'deny') throw new Error('Запись файлов запрещена в Центре безопасности');
        await apiSend('/api/fs/file', 'PUT', { path: args.path, content: args.content });
        return `Файл ${args.path} записан (${args.content.length} байт)`;
      }
      case 'run_command': {
        const perms = await apiGet<{ permissions: { agentExec: string } }>('/api/permissions').catch(() => ({ permissions: { agentExec: 'confirm' } } as any));
        if (perms.permissions.agentExec === 'deny') throw new Error('Команды агента запрещены в Центре безопасности');
        if (perms.permissions.agentExec === 'confirm') {
          const ok = await new Promise<boolean>((resolve) => {
            pendResolve.current = resolve;
            setPendingCmd({ cmd: String(args.cmd), id: Math.random().toString(36).slice(2) });
          });
          if (!ok) throw new Error('Пользователь отклонил команду');
        }
        const r = await apiSend<{ stdout: string; stderr: string; code: number }>('/api/exec', 'POST', { cmd: String(args.cmd) });
        const out = (`${r.stdout}${r.stderr}` || `(exit ${r.code})`).slice(0, 4000);
        return out + (r.code !== 0 ? `\n[exit ${r.code}]` : '');
      }
      case 'search_memory': {
        const q = String(args.query || '').toLowerCase();
        const hits = memory.filter((m) => (m.title + m.content).toLowerCase().includes(q));
        return JSON.stringify(hits.map((h) => ({ title: h.title, content: h.content.slice(0, 300) })));
      }
      case 'finish':
        return 'done';
      default: {
        /* External tools are executed only after a fresh registry lookup. */
        const catalog = await apiGet<{ tools: { id: string; implemented: boolean; enabled: boolean; requiresKey: boolean; hasKey: boolean }[] }>('/api/tools');
        const registered = catalog.tools.find((t) => t.id === name);
        if (!registered || !registered.implemented || !registered.enabled) {
          throw new Error(`Инструмент не зарегистрирован или отключён: ${name}`);
        }
        if (registered.requiresKey && !registered.hasKey) throw new Error(`Для ${name} нужен API-ключ`);
        const result = await apiSend<{ data: unknown }>(`/api/tools/${name}/run`, 'POST', { args });
        return JSON.stringify(result.data).slice(0, 12000);
      }
    }
  };

  /* ---------- send ---------- */
  const send = async () => {
    const text = draft.trim();
    if (!text || busy) return;
    const tid = ensureThread(text.slice(0, 42));
    const t = useChats.getState().threads.find((x) => x.id === tid)!;
    const userMsg = { id: Math.random().toString(36).slice(2), role: 'user' as const, content: text, ts: Date.now() };
    useChats.getState().addMessage(tid, userMsg);
    setDraft('');
    setBusy(true);
    setSteps([]);

    const history = [...t.messages, userMsg];

    if (mode === 'normal') {
      const asstId = Math.random().toString(36).slice(2);
      let acc = '';
      const ac = new AbortController();
      await streamChat(
        {
          model,
          system:
            'Ты — Nexora Agent, универсальный ассистент. Помогай с задачами: код, файлы, тексты, планы. Отвечай на языке пользователя. Кратко и по делу.',
          messages: history.map((m) => ({ role: m.role, content: m.content })),
          temperature: 0.6,
          maxTokens: 3000,
        },
        {
          onDelta: (d) => {
            acc += d;
            const el = document.getElementById(`agent-asst-${asstId}`);
            if (el) el.innerHTML = mdToHtml(acc);
          },
          onNote: (n) => toast(n, 'info'),
          onError: (msg) => {
            useChats.getState().addMessage(tid, { id: asstId, role: 'assistant', content: msg, ts: Date.now(), error: true });
            toast(msg, 'error');
          },
          onDone: () => {
            useChats.getState().addMessage(tid, { id: asstId, role: 'assistant', content: acc || 'Пустой ответ', ts: Date.now(), error: !acc });
          },
        },
        ac.signal,
      );
      setBusy(false);
      return;
    }

    /* command mode: real tool-calling loop */
    const sys = [
      'Ты — Nexora Agent в режиме команды. Ты работаешь с реальными инструментами рабочей области пользователя.',
      'Правила: планируй шаги, вызывай инструменты через tool_calls, после получения результата продолжай.',
      'Когда задача выполнена — обязательно вызови finish с кратким итогом для пользователя (по-русски).',
      'Отвечай на языке пользователя.',
      memory.length ? 'Память пользователя:\n' + memory.map((m) => `- ${m.title}: ${m.content}`).join('\n') : '',
    ]
      .filter(Boolean)
      .join('\n\n');

    const msgs: any[] = history.map((m) => ({ role: m.role, content: m.content }));
    let finalText = '';
    let done = false;

    for (let iter = 0; iter < 8 && !done; iter++) {
      const stepId = Math.random().toString(36).slice(2);
      try {
        const r = await apiSend<{ content: string; toolCalls?: { id: string; name: string; args: any }[]; error?: string; note?: string }>(
          '/api/chat',
          'POST',
          { model, system: sys, messages: msgs, tools: [...AGENT_TOOLS, ...externalTools], temperature: 0.3, maxTokens: 3000 },
        );
        if (r.error) throw new Error(r.error);
        if (r.note) toast(r.note, 'info');

        if (!r.toolCalls?.length) {
          finalText = r.content || 'Агент завершил работу без вызова инструментов.';
          done = true;
          break;
        }

        msgs.push({ role: 'assistant', content: r.content || null, tool_calls: r.toolCalls.map((c) => ({ id: c.id, type: 'function', function: { name: c.name, arguments: JSON.stringify(c.args) } })) });

        for (const tc of r.toolCalls) {
          const step: Step = { id: stepId + tc.id, tool: tc.name, args: tc.args, status: 'running' };
          setSteps((s) => [...s, step]);
          try {
            const result = await execTool(tc.name, tc.args);
            setSteps((s) => s.map((x) => (x.id === step.id ? { ...x, status: 'ok', result: result.slice(0, 500) } : x)));
            msgs.push({ role: 'tool', tool_call_id: tc.id, content: result });
            if (tc.name === 'finish') {
              finalText = tc.args?.summary || 'Задача выполнена.';
              done = true;
            }
          } catch (e: any) {
            const err = e.message || 'Ошибка инструмента';
            setSteps((s) => s.map((x) => (x.id === step.id ? { ...x, status: 'error', result: err } : x)));
            msgs.push({ role: 'tool', tool_call_id: tc.id, content: `Ошибка: ${err}` });
          }
        }
      } catch (e: any) {
        finalText = e.message || 'Ошибка агента';
        done = true;
      }
    }

    if (!done) finalText = 'Достигнут лимит шагов (8). Уточните задачу и продолжите.';

    useChats.getState().addMessage(tid, {
      id: Math.random().toString(36).slice(2),
      role: 'assistant',
      content: finalText,
      ts: Date.now(),
      model,
    });
    setBusy(false);
  };

  const resolvePending = (ok: boolean) => {
    setPendingCmd(null);
    pendResolve.current?.(ok);
    pendResolve.current = null;
  };

  return (
    <>
      {/* header */}
      <header className="flex items-center gap-3 px-7 h-[72px] flex-none relative z-20">
        <div className="relative">
          <button
            className="flex items-center gap-3 h-11 pl-3 pr-3.5 rounded-xl border border-[var(--color-line)] bg-[rgba(255,255,255,0.03)] hover:bg-[rgba(255,255,255,0.07)]"
            onClick={() => setHistoryOpen((v) => !v)}
          >
            <span
              className="w-8 h-8 rounded-lg grid place-items-center"
              style={{ background: 'rgba(255,138,30,0.12)', border: '1px solid rgba(255,138,30,0.3)', color: 'var(--accent)' }}
            >
              <Bot size={16} />
            </span>
            <span className="text-[14.5px] font-semibold max-w-[240px] truncate">
              {thread?.title || 'Новая задача'}
            </span>
            <ChevronDown size={16} className={`text-[var(--color-ink-3)] transition-transform ${historyOpen ? 'rotate-180' : ''}`} />
          </button>
          {historyOpen && (
            <div className="absolute top-[52px] left-0 w-[330px] nx-pop-in nx-card overflow-hidden z-50" style={{ boxShadow: '0 30px 70px -25px rgba(0,0,0,0.95)' }}>
              <div className="p-2.5 border-b border-[var(--color-line)]">
                <button className="w-full nx-btn nx-btn-primary" onClick={newThread}>
                  <Plus size={15} /> Новая задача
                </button>
              </div>
              <div className="max-h-[320px] overflow-y-auto py-1">
                {agentThreads.length === 0 && (
                  <div className="py-8 text-center text-[13px] text-[var(--color-ink-3)]">История задач пуста</div>
                )}
                {agentThreads.map((t) => (
                  <div
                    key={t.id}
                    className={`group flex items-center gap-2 px-4 h-10 cursor-pointer ${
                      t.id === thread?.id ? 'bg-[rgba(255,138,30,0.12)]' : 'hover:bg-[rgba(255,255,255,0.05)]'
                    }`}
                    onClick={() => switchThread(t.id)}
                  >
                    <MessageSquare size={14} className="text-[var(--color-ink-3)] flex-none" />
                    <span className="flex-1 truncate text-[13.5px]">{t.title}</span>
                    <button
                      className="opacity-0 group-hover:opacity-100 w-7 h-7 rounded-md grid place-items-center text-[var(--color-err)] hover:bg-[rgba(239,68,68,0.12)]"
                      onClick={(e) => {
                        e.stopPropagation();
                        removeThread(t.id);
                      }}
                    >
                      <Trash2 size={13} />
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* mode switch */}
        <div className="flex items-center p-1 rounded-xl border border-[var(--color-line)] bg-[rgba(255,255,255,0.03)] ml-2">
          {(
            [
              ['normal', 'Обычный', MessageSquare],
              ['command', 'Команда', Wrench],
            ] as [Mode, string, any][]
          ).map(([id, label, Icon]) => (
            <button
              key={id}
              onClick={() => setMode(id)}
              className={`h-8 px-3.5 rounded-lg text-[13px] font-semibold flex items-center gap-1.5 transition-colors ${
                mode === id ? 'bg-[rgba(255,138,30,0.16)] text-white' : 'text-[var(--color-ink-2)] hover:text-white'
              }`}
            >
              <Icon size={14} /> {label}
            </button>
          ))}
        </div>

        {mode === 'command' && (
          <span
            className="nx-chip text-[12px]"
            style={
              providerStyle === 'openai'
                ? { color: '#86efac', borderColor: 'rgba(34,197,94,0.35)' }
                : { color: '#fbbf24', borderColor: 'rgba(245,158,11,0.4)' }
            }
            title="Режим команды использует function calling API"
          >
            {providerStyle === 'openai' ? (
              <>
                <Check size={13} /> инструменты доступны
              </>
            ) : (
              <>
                <AlertTriangle size={13} /> нужны OpenAI-совместимые ключи
              </>
            )}
          </span>
        )}
      </header>

      {/* body */}
      <div ref={scrollRef} className="flex-1 overflow-y-auto px-7">
        <div className="max-w-[880px] mx-auto">
          {!thread || (thread.messages.length === 0 && !busy) ? (
            <div className="flex flex-col items-center justify-center text-center pt-6 pb-10 nx-fade-in">
              <Logo3D size={210} />
              <h2 className="text-[34px] font-extrabold tracking-tight mt-2">
                Универсальный <span style={{ color: 'var(--accent)' }}>агент</span>
              </h2>
              <p className="text-[15.5px] text-[var(--color-ink-2)] mt-2 max-w-[520px]">
                Поручайте задачи целиком: агент читает и пишет файлы, запускает команды и использует вашу память.
              </p>
              <div className="grid sm:grid-cols-3 gap-3.5 mt-8 w-full max-w-[640px]">
                {[
                  { icon: FolderTree, t: 'Файлы', d: 'Читает и пишет рабочую область' },
                  { icon: Terminal, t: 'Команды', d: 'Запуск с вашим подтверждением' },
                  { icon: Brain, t: 'Память', d: 'Учитывает сохранённые факты' },
                ].map((c) => (
                  <div key={c.t} className="nx-card p-4 text-left">
                    <c.icon size={19} className="text-[var(--accent)]" />
                    <div className="font-semibold text-[14px] mt-2.5">{c.t}</div>
                    <div className="text-[12.5px] text-[var(--color-ink-2)] mt-0.5">{c.d}</div>
                  </div>
                ))}
              </div>
              <div className="flex flex-wrap justify-center gap-3 mt-7">
                {['Проверь структуру моего проекта', 'Создай HTML-страницу в рабочей области', 'Объясни, что в памяти'].map((s) => (
                  <button
                    key={s}
                    className="nx-chip h-10 px-4"
                    onClick={() => {
                      setDraft(s);
                      inputRef.current?.focus();
                    }}
                  >
                    <Sparkles size={14} className="text-[var(--accent)]" /> {s}
                  </button>
                ))}
              </div>
            </div>
          ) : (
            <div className="py-6 space-y-5">
              {thread.messages.map((m) => (
                <div key={m.id} className={`flex gap-3.5 ${m.role === 'user' ? 'flex-row-reverse' : ''}`}>
                  <span
                    className="w-[34px] h-[34px] rounded-full grid place-items-center flex-none"
                    style={
                      m.role === 'user'
                        ? { background: 'linear-gradient(135deg,#3a3a42,#17171b)', border: '1px solid var(--color-line-strong)' }
                        : { background: 'linear-gradient(135deg, rgba(255,154,46,0.25), rgba(255,106,0,0.15))', border: '1px solid rgba(255,138,30,0.4)' }
                    }
                  >
                    {m.role === 'user' ? (
                      <span className="text-[13px] font-bold">ВЫ</span>
                    ) : (
                      <LogoMark size={22} />
                    )}
                  </span>
                  <div className={`min-w-0 max-w-[80%] ${m.role === 'user' ? 'items-end' : ''}`}>
                    <div className={`rounded-2xl px-4 py-3 text-[14.5px] leading-relaxed break-words ${m.role === 'user' ? 'nx-bubble-user' : 'nx-bubble-ai'} ${m.error ? 'border-[rgba(239,68,68,0.4)]' : ''}`}>
                      {m.role === 'user' ? (
                        <div className="whitespace-pre-wrap">{m.content}</div>
                      ) : (
                        <div
                          id={`agent-asst-${m.id}`}
                          className="nx-md"
                          dangerouslySetInnerHTML={{ __html: mdToHtml(m.content) }}
                        />
                      )}
                    </div>
                  </div>
                </div>
              ))}

              {steps.length > 0 && (
                <div className="ml-[46px] space-y-2">
                  <div className="text-[11.5px] font-semibold tracking-wider uppercase text-[#55555f]">Шаги выполнения</div>
                  {steps.map((s) => (
                    <StepCard key={s.id} step={s} />
                  ))}
                </div>
              )}

              {busy && (
                <div className="flex gap-3.5">
                  <span
                    className="w-[34px] h-[34px] rounded-full grid place-items-center flex-none"
                    style={{ background: 'linear-gradient(135deg, rgba(255,154,46,0.25), rgba(255,106,0,0.15))', border: '1px solid rgba(255,138,30,0.4)' }}
                  >
                    <LogoMark size={22} />
                  </span>
                  <div className="nx-bubble-ai rounded-2xl px-4 py-3.5 flex gap-1.5 items-center">
                    <span className="nx-typing-dot" />
                    <span className="nx-typing-dot" />
                    <span className="nx-typing-dot" />
                    <span className="text-[13px] text-[var(--color-ink-3)] ml-2">агент работает...</span>
                  </div>
                </div>
              )}
              <div className="h-4" />
            </div>
          )}
        </div>
      </div>

      {/* pending command confirmation */}
      {pendingCmd && (
        <div className="px-7 pb-2 flex-none">
          <div
            className="max-w-[880px] mx-auto nx-card p-4 nx-pop-in flex items-start gap-3"
            style={{ border: '1px solid rgba(245,158,11,0.5)', background: 'rgba(245,158,11,0.08)' }}
          >
            <AlertTriangle size={18} className="text-[var(--warn)] flex-none mt-0.5" />
            <div className="flex-1 min-w-0">
              <div className="text-[14px] font-semibold">Агент запросил выполнение команды</div>
              <code className="block mt-2 px-3 py-2 rounded-lg bg-[#0b0b0e] border border-[var(--color-line)] font-mono text-[12.5px] break-all">
                {pendingCmd.cmd}
              </code>
            </div>
            <div className="flex gap-2 flex-none">
              <button className="nx-btn" onClick={() => resolvePending(false)}>
                <X size={14} /> Отклонить
              </button>
              <button className="nx-btn nx-btn-primary" onClick={() => resolvePending(true)}>
                <Check size={14} /> Выполнить
              </button>
            </div>
          </div>
        </div>
      )}

      {/* composer */}
      <div className="px-7 pb-6 flex-none">
        <div
          className="max-w-[880px] mx-auto nx-card flex items-end gap-1.5 pl-3 pr-2.5 py-2"
          style={{
            background: 'linear-gradient(180deg, rgba(18,18,21,0.97), rgba(13,13,16,0.99))',
            boxShadow: '0 0 0 1px rgba(255,138,30,0.12), 0 24px 60px -35px rgba(0,0,0,0.9)',
          }}
        >
          <div className="w-9 h-9 rounded-lg grid place-items-center flex-none self-center">
            <LogoMark size={28} />
          </div>
          <textarea
            ref={inputRef}
            className="flex-1 bg-transparent outline-none text-[15px] placeholder:text-[var(--color-ink-3)] resize-none min-w-0 py-2.5 max-h-36"
            rows={1}
            placeholder={mode === 'command' ? 'Опишите задачу для агента — он возьмёт инструменты в работу...' : 'Задача для агента...'}
            value={draft}
            onChange={(e) => {
              setDraft(e.target.value);
              e.target.style.height = 'auto';
              e.target.style.height = Math.min(e.target.scrollHeight, 140) + 'px';
            }}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault();
                send();
              }
            }}
          />
          <div className="self-center mx-1">
            <ModelPicker value={model} onChange={(m) => { setModel(m); setDefaultModel(m); }} align="top" compact />
          </div>
          {busy ? (
            <button
              className="w-[64px] h-[60px] rounded-[20px] grid place-items-center flex-none self-center border border-[var(--color-line-strong)] bg-[rgba(255,255,255,0.06)]"
              onClick={() => window.location.reload()}
              title="Остановить"
            >
              <Square size={16} fill="currentColor" />
            </button>
          ) : (
            <button
              className="w-[64px] h-[60px] rounded-[20px] grid place-items-center transition-transform hover:scale-105 active:scale-95 flex-none self-center disabled:opacity-40"
              style={{ background: 'linear-gradient(135deg, #ff9a2e, #ff7a00)', color: '#fff', boxShadow: '0 10px 26px -10px rgba(255,122,26,0.85)' }}
              onClick={send}
              disabled={!draft.trim()}
            >
              <Send size={20} />
            </button>
          )}
        </div>
        <div className="max-w-[880px] mx-auto text-center text-[11.5px] text-[var(--color-ink-3)] mt-2.5">
          {mode === 'command'
            ? 'Режим команды: реальные инструменты проекта. Команды терминала выполняются после вашего подтверждения.'
            : 'Обычный режим — диалог с историей задач.'}
        </div>
      </div>
    </>
  );
}

function StepCard({ step }: { step: Step }) {
  const icon =
    step.tool === 'list_files' || step.tool === 'read_file' ? <FolderTree size={14} /> :
    step.tool === 'write_file' ? <FileText size={14} /> :
    step.tool === 'run_command' ? <Terminal size={14} /> :
    step.tool === 'search_memory' ? <Brain size={14} /> :
    <Flag size={14} />;
  const label: Record<string, string> = {
    list_files: 'Список файлов',
    read_file: 'Чтение файла',
    write_file: 'Запись файла',
    run_command: 'Команда',
    search_memory: 'Поиск в памяти',
    finish: 'Завершение',
  };
  return (
    <div
      className="nx-card px-4 py-3 nx-fade-in flex items-start gap-3"
      style={
        step.status === 'error'
          ? { border: '1px solid rgba(239,68,68,0.4)' }
          : step.status === 'ok'
            ? { border: '1px solid rgba(34,197,94,0.3)' }
            : undefined
      }
    >
      <span
        className="w-8 h-8 rounded-lg grid place-items-center flex-none"
        style={{
          background: step.status === 'error' ? 'rgba(239,68,68,0.14)' : 'rgba(255,138,30,0.12)',
          color: step.status === 'error' ? 'var(--color-err)' : 'var(--accent)',
        }}
      >
        {icon}
      </span>
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-2 text-[13.5px]">
          <b>{label[step.tool] || step.tool}</b>
          <span className="text-[var(--color-ink-3)] font-mono text-[12px] truncate">
            {step.tool === 'run_command' ? step.args?.cmd : step.tool === 'write_file' || step.tool === 'read_file' ? step.args?.path : step.tool === 'search_memory' ? step.args?.query : ''}
          </span>
          <span
            className="nx-badge ml-auto flex-none"
            style={{
              background:
                step.status === 'ok' ? 'rgba(34,197,94,0.14)' :
                step.status === 'error' ? 'rgba(239,68,68,0.14)' :
                step.status === 'pending' ? 'rgba(245,158,11,0.14)' : 'rgba(255,255,255,0.07)',
              color:
                step.status === 'ok' ? '#86efac' :
                step.status === 'error' ? '#fca5a5' :
                step.status === 'pending' ? '#fbbf24' : 'var(--color-ink-2)',
            }}
          >
            {step.status === 'ok' ? 'выполнено' : step.status === 'error' ? 'ошибка' : step.status === 'pending' ? 'ожидание' : 'выполняется'}
          </span>
        </div>
        {step.result && (
          <pre className="mt-1.5 text-[12px] text-[var(--color-ink-2)] bg-[#0b0b0e] border border-[var(--color-line)] rounded-lg px-3 py-2 overflow-x-auto max-h-28 whitespace-pre-wrap font-mono">
            {step.result}
          </pre>
        )}
      </div>
    </div>
  );
}
