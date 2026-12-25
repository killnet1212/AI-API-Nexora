import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  MessageSquare, MessageSquareMore, ChevronDown, Plus, Trash2, Pencil, Check, X, Send, Paperclip,
  LayoutGrid, Server, Brain, Database, Settings, Copy, RotateCcw, Square, Sparkles, Code2,
  BarChart3, Wrench, AlertCircle, User, Zap,
} from 'lucide-react';
import { Logo3D, LogoMark } from '../components/logo/NexoraLogo';
import ModelPicker, { fetchModels } from '../components/chat/ModelPicker';
import { Avatar } from '../components/layout/TopBarActions';
import { useChats, useLibrary, useUi, useProfile, useGen } from '../lib/store';
import { streamChat } from '../lib/api';
import { usePop } from '../lib/popover';
import PopoverPanel from '../components/ui/PopoverPanel';
import { mdToHtml } from '../lib/md';

const ACTIONS = [
  { label: 'Написать код', icon: Code2, fill: 'Напиши код: ', width: 243 },
  { label: 'Объяснить концепт', icon: BarChart3, fill: 'Объясни концепт: ', width: 286 },
  { label: 'Обработать файл', icon: Zap, file: true, width: 273 },
  { label: 'Доступ к инструментам', icon: LayoutGrid, to: '/tools', width: 329 },
];

export default function ChatPage() {
  const nav = useNavigate();
  const {
    threads, activeId, createThread, setActive, addMessage, patchMessage,
    removeThread, renameThread, defaultModel, setDefaultModel,
  } = useChats();
  const toast = useUi((s) => s.toast);
  const profileName = useProfile((s) => s.name);
  const memory = useLibrary((s) => s.memory);
  const prompts = useLibrary((s) => s.prompts);

  const thread = threads.find((t) => t.id === activeId) || null;

  const [draft, setDraft] = useState('');
  const [model, setModel] = useState(thread?.model || defaultModel);

  // Без ключей — по умолчанию бесплатный мозг
  useEffect(() => {
    fetchModels()
      .then((d) => {
        if (!d.connected.length) {
          setDefaultModel('openai-fast');
          setModel('openai-fast');
        }
      })
      .catch(() => {});
  }, []);
  const [streaming, setStreaming] = useState<{ id: string; text: string } | null>(null);
  const [streamErr, setStreamErr] = useState<string | null>(null);
  const histPop = usePop('chat-history');
  const toolsPop = usePop('chat-tools');
  const genPop = usePop('chat-gen');
  const memPop = usePop('chat-memory');
  const [renaming, setRenaming] = useState<string | null>(null);
  const [renameVal, setRenameVal] = useState('');
  const [useMemory, setUseMemory] = useState(true);
  const gen = useGen((st) => st.gen);
  const setGen = useGen((st) => st.setGen);

  const abortRef = useRef<AbortController | null>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    if (!activeId && threads.length) setActive(threads[0].id);
    if (!activeId && !threads.length) createThread(defaultModel);
    const prefill = sessionStorage.getItem('nexora:prefill');
    if (prefill) {
      sessionStorage.removeItem('nexora:prefill');
      setDraft(prefill);
      setTimeout(() => inputRef.current?.focus(), 60);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (thread) setModel(thread.model);
  }, [thread?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight, behavior: 'smooth' });
  }, [thread?.messages.length, streaming?.text]);

  const stop = useCallback(() => {
    abortRef.current?.abort();
    abortRef.current = null;
    setStreaming(null);
  }, []);

  const send = useCallback(
    async (text?: string) => {
      const content = (text ?? draft).trim();
      if (!content || streaming) return;
      let tid = activeId;
      if (!tid) tid = createThread(model);
      const t = threads.find((x) => x.id === tid);

      const userMsg = {
        id: Math.random().toString(36).slice(2),
        role: 'user' as const,
        content,
        ts: Date.now(),
      };
      addMessage(tid!, userMsg);
      setDraft('');
      setStreamErr(null);

      const history = [...(t?.messages || []), userMsg];
      const asstId = Math.random().toString(36).slice(2);
      setStreaming({ id: asstId, text: '' });

      const systemParts = [`Ты — Nexora AI, полезный ассистент. Отвечай на языке пользователя (русский, если не просят иное).`];
      if (gen.system.trim()) systemParts.push(gen.system.trim());
      if (useMemory && memory.length) {
        systemParts.push('Сохранённая память пользователя:\n' + memory.map((m) => `- ${m.title}: ${m.content}`).join('\n'));
      }

      const ac = new AbortController();
      abortRef.current = ac;
      let acc = '';
      const started = Date.now();

      await streamChat(
        {
          model,
          system: systemParts.join('\n\n'),
          messages: history.map((m) => ({ role: m.role, content: m.content })),
          temperature: gen.temperature,
          maxTokens: gen.maxTokens,
        },
        {
          onDelta: (d) => {
            acc += d;
            setStreaming({ id: asstId, text: acc });
          },
          onNote: (n) => toast(n, 'info'),
          onError: (msg) => {
            setStreaming(null);
            setStreamErr(msg);
            addMessage(tid!, {
              id: asstId,
              role: 'assistant',
              content: msg,
              ts: Date.now(),
              model,
              error: true,
            });
            toast(msg, 'error');
          },
          onDone: () => {
            setStreaming(null);
            if (acc.trim()) {
              addMessage(tid!, {
                id: asstId,
                role: 'assistant',
                content: acc,
                ts: Date.now(),
                model,
              });
            } else if (!streamErr) {
              addMessage(tid!, {
                id: asstId,
                role: 'assistant',
                content: 'Пустой ответ от модели. Проверьте ключ и выбранную модель.',
                ts: Date.now(),
                model,
                error: true,
              });
            }
            void started;
          },
        },
        ac.signal,
      );
      abortRef.current = null;
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [draft, activeId, model, streaming, threads, gen, useMemory, memory],
  );

  const attach = (file?: File) => {
    if (!file) return;
    if (file.size > 2_000_000) return toast('Файл больше 2 МБ', 'error');
    const r = new FileReader();
    r.onload = () =>
      send(`Прикрепляю файл «${file.name}»:\n\n\`\`\`\n${String(r.result).slice(0, 6000)}\n\`\`\`\n\nПомоги с этим файлом.`);
    r.readAsText(file);
  };

  const regenerate = async () => {
    if (!thread || streaming) return;
    const msgs = [...thread.messages];
    while (msgs.length && msgs[msgs.length - 1].role !== 'user') msgs.pop();
    if (!msgs.length) return;
    // drop trailing assistant/error messages from store
    useChats.setState((s) => ({
      threads: s.threads.map((t) => {
        if (t.id !== thread.id) return t;
        const arr = [...t.messages];
        while (arr.length && arr[arr.length - 1].role !== 'user') arr.pop();
        return { ...t, messages: arr };
      }),
    }));
    const lastUser = msgs[msgs.length - 1].content;
    setDraft(lastUser);
    setTimeout(() => send(lastUser), 30);
  };

  useEffect(() => {
    const onRegen = () => regenerate();
    window.addEventListener('nexora:regenerate', onRegen);
    return () => window.removeEventListener('nexora:regenerate', onRegen);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [thread?.id, streaming, model]);

  const empty = !thread || (thread.messages.length === 0 && !streaming);

  return (
    <>
      {/* ---------- top bar ---------- */}
      <header className="flex items-start gap-3 px-7 h-[103px] pt-0 flex-none relative z-20">
        <div className="pointer-events-none absolute left-4 right-[137px] top-0 h-[64px] rounded-[24px] border border-[var(--color-line)] bg-[rgba(255,255,255,0.015)]" />
        <div className="pointer-events-none absolute left-[50px] right-[157px] top-[64px] h-px bg-[var(--color-line)]" />
        <div className="relative z-10">
          <button
            className="flex items-center gap-3 w-[320px] h-[64px] pl-6 pr-3 rounded-xl border border-transparent bg-transparent hover:bg-[rgba(255,255,255,0.025)] transition-colors"
            data-pop="chat-history"
            aria-expanded={histPop.isOpen}
            onClick={(e) => histPop.toggle(e.currentTarget)}
          >
            <span className="w-10 h-10 mr-5 rounded-lg grid place-items-center flex-none text-[var(--color-ink)]">
              <MessageSquareMore size={32} />
            </span>
            <span className="text-[20px] font-semibold max-w-[180px] truncate">
              {thread?.title || 'Новый чат'}
            </span>
            <ChevronDown size={18} className={`text-[var(--color-ink-3)] transition-transform ${histPop.isOpen ? 'rotate-180' : ''}`} />
          </button>

          {histPop.isOpen && (
            <PopoverPanel
              id="chat-history"
              closing={histPop.closing}
              onClose={histPop.close}
              title="История чатов"
              align="left"
              side="bottom"
              width={340}
              className="overflow-hidden"
            >
              <div className="p-2.5 border-b border-[var(--color-line)]">
                <button
                  className="w-full nx-btn nx-btn-primary"
                  onClick={() => {
                    createThread(defaultModel);
                    histPop.close();
                    setDraft('');
                    inputRef.current?.focus();
                  }}
                >
                  <Plus size={15} /> Новый чат
                </button>
              </div>
              <div className="max-h-[340px] overflow-y-auto py-1">
                {threads.length === 0 && (
                  <div className="py-8 text-center text-[13px] text-[var(--color-ink-3)]">История пуста</div>
                )}
                {threads.map((t) => (
                  <div key={t.id} className="group px-2 py-0.5">
                    {renaming === t.id ? (
                      <div className="flex items-center gap-1.5">
                        <input
                          className="nx-input h-9 flex-1"
                          value={renameVal}
                          autoFocus
                          onChange={(e) => setRenameVal(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') {
                              renameThread(t.id, renameVal.trim() || t.title);
                              setRenaming(null);
                            }
                            if (e.key === 'Escape') {
                              e.stopPropagation();
                              setRenaming(null);
                            }
                          }}
                        />
                        <button className="nx-icon-btn w-8 h-8" onClick={() => { renameThread(t.id, renameVal.trim() || t.title); setRenaming(null); }}>
                          <Check size={15} />
                        </button>
                      </div>
                    ) : (
                      <div
                        className={`flex items-center gap-2 px-2.5 h-10 rounded-lg cursor-pointer transition-colors ${
                          t.id === activeId ? 'bg-[rgba(255,138,30,0.12)]' : 'hover:bg-[rgba(255,255,255,0.05)]'
                        }`}
                        onClick={() => {
                          setActive(t.id);
                          histPop.close();
                        }}
                      >
                        <MessageSquare size={14} className="text-[var(--color-ink-3)] flex-none" />
                        <span className="flex-1 truncate text-[13.5px]">{t.title}</span>
                        <button
                          className="opacity-0 group-hover:opacity-100 w-7 h-7 rounded-md grid place-items-center hover:bg-[rgba(255,255,255,0.08)]"
                          onClick={(e) => {
                            e.stopPropagation();
                            setRenaming(t.id);
                            setRenameVal(t.title);
                          }}
                        >
                          <Pencil size={13} />
                        </button>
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
                    )}
                  </div>
                ))}
              </div>
            </PopoverPanel>
          )}
        </div>
      </header>

      {/* ---------- body ---------- */}
      <div ref={scrollRef} className="flex-1 overflow-y-auto">
        <div className="w-full px-6 lg:px-10">
          {empty ? (
            <EmptyState
              name={profileName}
              onAction={(a) => {
                if ('to' in a && a.to) return nav(a.to);
                if ('file' in a && a.file) return fileRef.current?.click();
                inputRef.current?.focus();
                setDraft((a as any).fill || '');
              }}
            />
          ) : (
            <div className="py-6 space-y-6">
              {thread?.messages.filter((m) => m.content || m.id === streaming?.id).map((m) => (
                <Message
                  key={m.id}
                  role={m.role}
                  content={m.content}
                  error={m.error}
                  ts={m.ts}
                  model={m.model}
                  streaming={streaming?.id === m.id}
                  streamText={streaming?.id === m.id ? streaming.text : undefined}
                  isMe={m.role === 'user'}
                />
              ))}
              {streaming && !thread?.messages.some((m) => m.id === streaming.id) && (
                <Message role="assistant" content="" streaming streamText={streaming.text} ts={Date.now()} isMe={false} />
              )}
              <div className="h-4" />
            </div>
          )}
        </div>
      </div>

      {/* ---------- composer ---------- */}
      <div className="px-3 lg:px-8 pb-5 flex-none relative z-10">
          {streamErr && (
            <div className="mb-2.5 flex items-center gap-2 text-[13px] px-3.5 py-2.5 rounded-xl border border-[rgba(239,68,68,0.35)] bg-[rgba(239,68,68,0.08)] text-[#fca5a5]">
              <AlertCircle size={15} className="flex-none" />
              <span className="flex-1">{streamErr}</span>
              <button className="nx-btn h-7 px-2.5 text-[12px]" onClick={() => setStreamErr(null)}>
                <X size={13} />
              </button>
            </div>
          )}
          <div
            className="nx-card nx-composer flex items-end gap-1.5 pl-3.5 pr-[2px] py-3"
            style={{
              borderRadius: 18,
              background: '#0a0a0a',
              boxShadow: '0 24px 60px -35px rgba(0,0,0,0.9), 0 0 0 1px rgba(255,255,255,0.06)',
            }}
          >
            <span className="flex-none self-center mr-1">
              <Avatar size={36} />
            </span>
            <textarea
              ref={inputRef}
              className="flex-1 self-center bg-transparent outline-none text-[18px] leading-6 placeholder:text-[var(--color-ink-2)] resize-none min-w-0 py-0 max-h-40"
              rows={1}
              placeholder="Напиши свой запрос..."
              value={draft}
              onChange={(e) => {
                setDraft(e.target.value);
                e.target.style.height = 'auto';
                e.target.style.height = Math.min(e.target.scrollHeight, 160) + 'px';
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.shiftKey) {
                  e.preventDefault();
                  send();
                }
              }}
            />
            <input ref={fileRef} type="file" className="hidden" onChange={(e) => attach(e.target.files?.[0])} />

            <div className="relative self-center">
              <button className="nx-icon-btn" title="Прикрепить файл" onClick={() => fileRef.current?.click()}>
                <Paperclip size={26} />
              </button>
            </div>
            <div className="relative self-center">
              <button
                className="nx-icon-btn"
                title="Инструменты"
                data-pop="chat-tools"
                aria-expanded={toolsPop.isOpen}
                onClick={(e) => toolsPop.toggle(e.currentTarget)}
                style={toolsPop.isOpen ? { background: 'rgba(255,133,0,0.14)', color: 'var(--accent)' } : undefined}
              >
                <LayoutGrid size={26} />
              </button>
              {toolsPop.isOpen && (
                <PopoverPanel
                  id="chat-tools"
                  closing={toolsPop.closing}
                  onClose={toolsPop.close}
                  title="Сервисы и инструменты"
                  side="top"
                  width={288}
                >
                  <div className="p-1.5">
                  {prompts.slice(0, 4).map((p) => (
                    <button
                      key={p.id}
                      className="w-full text-left px-3 h-9 rounded-lg text-[13.5px] hover:bg-[rgba(255,255,255,0.06)] flex items-center gap-2.5"
                      onClick={() => {
                        setDraft(p.content);
                        toolsPop.close();
                        inputRef.current?.focus();
                      }}
                    >
                      <Sparkles size={14} className="text-[var(--accent)] flex-none" />
                      <span className="truncate">{p.title}</span>
                    </button>
                  ))}
                  <div className="border-t border-[var(--color-line)] my-1" />
                  <button
                    className="w-full text-left px-3 h-9 rounded-lg text-[13.5px] hover:bg-[rgba(255,255,255,0.06)] flex items-center gap-2.5"
                    onClick={() => {
                      toolsPop.close();
                      nav('/tools/services');
                    }}
                  >
                    <Server size={14} className="text-[var(--color-ink-3)]" /> Все сервисы
                  </button>
                  </div>
                </PopoverPanel>
              )}
            </div>
            <div className="relative self-center">
              <button
                className="nx-icon-btn"
                title="Размышление и параметры ответа"
                data-pop="chat-gen"
                aria-expanded={genPop.isOpen}
                onClick={(e) => genPop.toggle(e.currentTarget)}
                style={genPop.isOpen ? { background: 'rgba(255,133,0,0.14)', color: 'var(--accent)' } : undefined}
              >
                <Settings size={26} />
              </button>
              {genPop.isOpen && (
                <PopoverPanel
                  id="chat-gen"
                  closing={genPop.closing}
                  onClose={genPop.close}
                  side="top"
                  width={320}
                  title={<><Brain size={14} className="text-[var(--accent)]" /> Размышление и параметры ответа</>}
                >
                  <div className="p-4 space-y-4">
                  <label className="block">
                    <span className="text-[12.5px] text-[var(--color-ink-2)] flex justify-between mb-1.5">
                      Температура <b className="text-white">{gen.temperature.toFixed(2)}</b>
                    </span>
                    <input
                      type="range" min={0} max={2} step={0.05} value={gen.temperature}
                      className="w-full accent-[var(--accent)]"
                      onChange={(e) => setGen({ ...gen, temperature: Number(e.target.value) })}
                    />
                  </label>
                  <label className="block">
                    <span className="text-[12.5px] text-[var(--color-ink-2)] flex justify-between mb-1.5">
                      Макс. токенов <b className="text-white">{gen.maxTokens}</b>
                    </span>
                    <input
                      type="range" min={256} max={8192} step={256} value={gen.maxTokens}
                      className="w-full accent-[var(--accent)]"
                      onChange={(e) => setGen({ ...gen, maxTokens: Number(e.target.value) })}
                    />
                  </label>
                  <label className="block">
                    <span className="text-[12.5px] text-[var(--color-ink-2)] block mb-1.5">Системная инструкция</span>
                    <textarea
                      className="nx-input h-20 py-2 text-[13px]"
                      placeholder="Например: отвечай кратко и по делу"
                      value={gen.system}
                      onChange={(e) => setGen({ ...gen, system: e.target.value })}
                    />
                  </label>
                  </div>
                </PopoverPanel>
              )}
            </div>
            <div className="relative self-center">
              <button
                className="nx-icon-btn"
                title={useMemory ? 'Память подключена к ответам' : 'Память отключена'}
                data-pop="chat-memory"
                aria-expanded={memPop.isOpen}
                onClick={(e) => memPop.toggle(e.currentTarget)}
                style={memPop.isOpen ? { color: 'var(--accent)' } : undefined}
              >
                <Database size={26} />
              </button>
              {memPop.isOpen && (
                <PopoverPanel
                  id="chat-memory"
                  closing={memPop.closing}
                  onClose={memPop.close}
                  title={<>Память ({memory.length})</>}
                  meta={<button className={`nx-switch ${useMemory ? 'on' : ''}`} aria-label="Использовать память" onClick={() => setUseMemory(!useMemory)} />}
                  side="top"
                  width={288}
                >
                  <div className="p-3.5">
                  <div className="text-[12px] text-[var(--color-ink-3)] mb-2.5">
                    {useMemory ? 'Записи из памяти добавляются в контекст ответов.' : 'Память не используется в ответах.'}
                  </div>
                  <div className="max-h-40 overflow-y-auto space-y-1.5">
                    {memory.length === 0 && <div className="text-[12.5px] text-[var(--color-ink-3)] py-2">Пока пусто — добавьте записи в Инструментах → Память.</div>}
                    {memory.slice(0, 6).map((m) => (
                      <div key={m.id} className="text-[12.5px] px-2.5 py-2 rounded-lg bg-[rgba(255,255,255,0.04)] border border-[var(--color-line)]">
                        <b>{m.title}</b> — {m.content.slice(0, 60)}
                      </div>
                    ))}
                  </div>
                  <button className="nx-btn w-full mt-2.5 h-8 text-[12.5px]" onClick={() => { memPop.close(); nav('/tools/memory'); }}>
                    Управление памятью
                  </button>
                  </div>
                </PopoverPanel>
              )}
            </div>

            <div className="w-px h-10 bg-[rgba(255,255,255,0.35)] mx-2 self-center flex-none" />
            <div className="self-center mx-1">
              <ModelPicker
                value={model}
                onChange={(m) => {
                  setModel(m);
                  setDefaultModel(m);
                  if (thread) {
                    useChats.setState((s) => ({
                      threads: s.threads.map((t) => (t.id === thread.id ? { ...t, model: m } : t)),
                    }));
                  }
                }}
                align="top"
                compact
              />
            </div>

            {streaming ? (
              <button
                className="w-[60px] h-[58px] rounded-[20px] grid place-items-center flex-none self-center border border-[var(--color-line-strong)] bg-[rgba(255,255,255,0.06)]"
                onClick={stop}
                title="Остановить"
              >
                <Square size={16} fill="currentColor" />
              </button>
            ) : (
              <button
                className="w-[60px] h-[58px] rounded-[20px] grid place-items-center transition-transform hover:scale-105 active:scale-95 flex-none self-center disabled:opacity-100"
                style={{
                  background: 'linear-gradient(135deg, #ff9a2e, #ff7a00)',
                  color: '#fff',
                  boxShadow: '0 10px 26px -10px rgba(255,122,26,0.85)',
                }}
                onClick={() => send()}
                disabled={!draft.trim()}
                aria-label="Отправить"
              >
                <Send size={24} />
              </button>
            )}
          </div>
      </div>
    </>
  );
}

/* ================= empty state ================= */

function EmptyState({ name, onAction }: { name: string; onAction: (a: any) => void }) {
  return (
    <div className="relative left-[-10px] flex flex-col items-center justify-center text-center pt-[100px] pb-10 nx-fade-in">
      <Logo3D size={218} imageHeight={132} withOrbit={false} image="/nexora-reference-n.png" className="relative left-[2px] top-[-1px]" />
      <h2 className="text-[60px] leading-[1.1] font-extrabold tracking-tight mt-[26px]">
        Nexora <span style={{ color: 'var(--accent)' }}>AI</span>
      </h2>
      <p className="text-[25px] leading-[1.2] text-[var(--color-ink-2)] mt-1">Ваш ИИ-помощник. Задавайте вопросы.</p>

      <div className="relative left-[-10px] flex flex-wrap justify-center gap-[20px] mt-[34px] w-full max-w-[1240px] px-2">
        {ACTIONS.map((a) => (
          <button
            key={a.label}
            onClick={() => onAction(a)}
            className="group flex items-center justify-center gap-[26px] h-[68px] px-4 rounded-[24px] border border-[var(--color-line)] bg-[rgba(255,255,255,0.03)] hover:bg-[rgba(255,255,255,0.07)] hover:border-[rgba(255,138,30,0.4)] transition-all hover:-translate-y-0.5 flex-none"
            style={{ width: a.width, boxShadow: '0 10px 30px -18px rgba(0,0,0,0.9)' }}
          >
            <a.icon
              size={36}
              strokeWidth={a.label === 'Объяснить концепт' ? 3.2 : 2.1}
              fill={a.label === 'Обработать файл' || a.label === 'Доступ к инструментам' ? 'currentColor' : 'none'}
              className="text-[var(--accent)] flex-none"
            />
            <span className="text-[18px] font-medium whitespace-nowrap">{a.label}</span>
          </button>
        ))}
      </div>
    </div>
  );
}

/* ================= message ================= */

function Message({
  role, content, error, ts, model, streaming, streamText, isMe,
}: {
  role: string;
  content: string;
  error?: boolean;
  ts: number;
  model?: string;
  streaming?: boolean;
  streamText?: string;
  isMe: boolean;
}) {
  const [copied, setCopied] = useState(false);
  const text = streaming ? (streamText ?? '') : content;
  const html = useMemo(() => (role === 'user' ? '' : mdToHtml(text)), [role, text]);

  // Копирование ТОЛЬКО кода из блока (как в DeepSeek)
  const onMdClick = async (e: React.MouseEvent) => {
    const btn = (e.target as HTMLElement).closest('[data-copy-code]') as HTMLButtonElement | null;
    if (!btn) return;
    const block = btn.closest('.nx-codeblock');
    const code = block?.querySelector('pre code')?.textContent ?? '';
    try {
      await navigator.clipboard.writeText(code);
      btn.textContent = 'Скопировано';
      setTimeout(() => { btn.textContent = 'Копировать'; }, 1400);
    } catch {
      /* noop */
    }
  };

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      /* clipboard unavailable */
    }
  };

  return (
    <div className={`flex gap-3.5 nx-fade-in ${isMe ? 'flex-row-reverse' : ''}`}>
      <div className="flex-none pt-0.5">
        {isMe ? <Avatar size={34} /> : (
          <span
            className="w-[34px] h-[34px] rounded-full grid place-items-center"
            style={{
              background: 'linear-gradient(135deg, rgba(255,154,46,0.25), rgba(255,106,0,0.15))',
              border: '1px solid rgba(255,138,30,0.4)',
            }}
          >
            <LogoMark size={22} />
          </span>
        )}
      </div>
      <div className={`min-w-0 max-w-[78%] ${isMe ? 'items-end' : ''}`}>
        <div className={`flex items-center gap-2 mb-1.5 text-[11.5px] text-[var(--color-ink-3)] ${isMe ? 'justify-end' : ''}`}>
          <span className="font-semibold text-[var(--color-ink-2)]">{isMe ? 'Вы' : 'Nexora AI'}</span>
          {!isMe && model && <span className="font-mono opacity-70">{model}</span>}
          <span>{new Date(ts).toLocaleTimeString('ru', { hour: '2-digit', minute: '2-digit' })}</span>
        </div>

        <div
          className={`rounded-2xl px-4 py-3 text-[14.5px] leading-relaxed break-words ${
            isMe ? 'nx-bubble-user' : 'nx-bubble-ai'
          } ${error ? 'border-[rgba(239,68,68,0.4)] bg-[rgba(239,68,68,0.07)]' : ''}`}
        >
          {isMe ? (
            <div className="whitespace-pre-wrap">{text}</div>
          ) : (
            <div className="nx-md" onClick={onMdClick} dangerouslySetInnerHTML={{ __html: html }} />
          )}
          {streaming && !text && (
            <div className="flex items-center gap-1.5 h-5">
              <span className="nx-typing-dot" />
              <span className="nx-typing-dot" />
              <span className="nx-typing-dot" />
            </div>
          )}
          {streaming && text && (
            <span
              className="inline-block w-2 h-4 ml-0.5 align-text-bottom"
              style={{ background: 'var(--accent)', animation: 'nx-typing 1s infinite' }}
            />
          )}
        </div>

        {!streaming && text && (
          <div className={`flex items-center gap-1 mt-1.5 ${isMe ? 'justify-end' : ''}`}>
            <button
              className="h-7 px-2 rounded-lg text-[11.5px] text-[var(--color-ink-3)] hover:bg-[rgba(255,255,255,0.06)] hover:text-white flex items-center gap-1.5 transition-colors"
              onClick={copy}
            >
              {copied ? <Check size={13} className="text-[var(--color-ok)]" /> : <Copy size={13} />}
              {copied ? 'Скопировано' : 'Копировать'}
            </button>
            {!isMe && !error && !streaming && (
              <button
                className="h-7 px-2 rounded-lg text-[11.5px] text-[var(--color-ink-3)] hover:bg-[rgba(255,255,255,0.06)] hover:text-white flex items-center gap-1.5 transition-colors"
                onClick={() => window.dispatchEvent(new CustomEvent('nexora:regenerate'))}
                title="Повторить ответ"
              >
                <RotateCcw size={13} /> Повторить
              </button>
            )}
            {isMe && (
              <span className="h-7 px-2 flex items-center text-[11.5px] text-[var(--color-ink-3)]">
                <User size={12} className="mr-1" /> сообщение
              </span>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
