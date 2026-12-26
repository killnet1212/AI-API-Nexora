import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Sparkles, Search, ArrowRight, Clock, MoreVertical,
  Paperclip, LayoutGrid, Settings, Trash2, FolderOpen, FileCode2, Zap,
  Briefcase, FileText, Rocket, WandSparkles, BarChart3, Puzzle, ShieldCheck, Activity, TrendingUp, X,
} from 'lucide-react';
import ModelPicker, { fetchModels } from '../components/chat/ModelPicker';
import { useChats, useProfile, useUi, useGen } from '../lib/store';
import { apiGet, streamChat } from '../lib/api';
import { mdToHtml } from '../lib/md';
import { usePopoverStore, usePop } from '../lib/popover';
import PopoverPanel from '../components/ui/PopoverPanel';
import Sparkline, { makeSeries } from '../components/home/Sparkline';
import ClaudeMark from '../components/logo/ClaudeMark';
import { SendButton, StopButton } from '../components/ui/SendButton';
import { Avatar } from '../components/layout/TopBarActions';
import type { FileNode } from '../lib/types';

interface RecentFile {
  name: string;
  path: string;
  mtime: number;
}

interface Stats {
  requests: number;
  errors: number;
  tokensIn: number;
  tokensOut: number;
}

interface LogRowLite {
  ts: number;
  status: 'ok' | 'error';
}

interface Health {
  ok: boolean;
  version: string;
  uptime: number;
  keys: number;
  providersConnected: number;
  live: boolean;
}

const PURPLE = '#a78bfa';
const ORANGE = '#ffb347';

function countFiles(nodes: FileNode[]): number {
  let n = 0;
  for (const node of nodes) {
    if (node.type === 'file') n += 1;
    if (node.children?.length) n += countFiles(node.children);
  }
  return n;
}

function formatUptime(s: number): string {
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  if (h > 24) return `${Math.floor(h / 24)} д ${h % 24} ч`;
  if (h > 0) return `${h} ч ${m} мин`;
  if (m > 0) return `${m} мин`;
  return `${Math.floor(s)} с`;
}

function fmtNum(n: number): string {
  return n.toLocaleString('ru-RU');
}

export default function HomePage() {
  const nav = useNavigate();
  const setProfileOpen = useUi((s) => s.setProfileOpen);
  const name = useProfile((s) => s.name);
  const defaultModel = useChats((s) => s.defaultModel);
  const setDefaultModel = useChats((s) => s.setDefaultModel);
  const threads = useChats((s) => s.threads);
  const removeThread = useChats((s) => s.removeThread);
  const toast = useUi((s) => s.toast);
  const setPaletteOpen = useUi((s) => s.setPaletteOpen);
  const gen = useGen((st) => st.gen);
  const setGen = useGen((st) => st.setGen);
  const genPop = usePop('home-gen');

  const [draft, setDraft] = useState('');
  const [model, setModel] = useState(defaultModel);
  const [recent, setRecent] = useState<RecentFile[]>([]);
  const [files, setFiles] = useState<number | null>(null);
  const [stats, setStats] = useState<Stats | null>(null);
  const [health, setHealth] = useState<Health | null>(null);
  const [logs, setLogs] = useState<LogRowLite[]>([]);
  const fileRef = useRef<HTMLInputElement>(null);
  const abortRef = useRef<AbortController | null>(null);
  const [answer, setAnswer] = useState('');
  const [answerQuery, setAnswerQuery] = useState('');
  const [answerError, setAnswerError] = useState<string | null>(null);
  const [streaming, setStreaming] = useState(false);
  const activePop = usePopoverStore((st) => st.active);
  const closingPop = usePopoverStore((st) => st.closing);
  const menuFor =
    activePop === 'home-quick'
      ? 'quick'
      : activePop && activePop.startsWith('home-recent:')
        ? activePop.slice('home-recent:'.length)
        : null;

  useEffect(() => {
    apiGet<{ rows: RecentFile[] }>('/api/fs/recent')
      .then((r) => setRecent(r.rows))
      .catch(() => setRecent([]));
    apiGet<{ tree: FileNode[] }>('/api/fs/tree')
      .then((r) => setFiles(countFiles(r.tree)))
      .catch(() => setFiles(null));
    apiGet<Stats>('/api/stats').then(setStats).catch(() => setStats(null));
    apiGet<Health>('/api/health').then(setHealth).catch(() => setHealth(null));
    apiGet<{ rows: LogRowLite[] }>('/api/logs?limit=600')
      .then((r) => setLogs(r.rows ?? []))
      .catch(() => setLogs([]));
  }, []);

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

  // Home composer sends the prompt inline and renders the AI answer below the feed.
  const send = (text?: string) => {
    const content = (text ?? draft).trim();
    if (!content || streaming) return;
    abortRef.current?.abort();
    setDefaultModel(model);
    setDraft('');
    setAnswerQuery(content);
    setAnswer('');
    setAnswerError(null);
    setStreaming(true);
    const ac = new AbortController();
    abortRef.current = ac;
    let acc = '';
    const systemParts = ['Ты — Nexora AI, полезный ассистент. Отвечай на языке пользователя (русский, если не просят иное).'];
    if (gen.system.trim()) systemParts.push(gen.system.trim());
    void streamChat(
      { model, system: systemParts.join('\n\n'), messages: [{ role: 'user', content }], temperature: gen.temperature, maxTokens: gen.maxTokens },
      {
        onDelta: (d) => { acc += d; setAnswer(acc); },
        onNote: (n) => toast(n, 'info'),
        onError: (msg) => { setAnswerError(msg); setStreaming(false); },
        onDone: () => { setStreaming(false); abortRef.current = null; },
      },
      ac.signal,
    );
  };


  const attachFile = (file?: File) => {
    if (!file) return;
    if (file.size > 2_000_000) {
      toast('Файл больше 2 МБ — прикрепите меньший файл', 'error');
      return;
    }
    const r = new FileReader();
    r.onload = () => {
      const text = String(r.result);
      send(
        `Прикрепляю файл «${file.name}»:\n\n\`\`\`\n${text.slice(0, 6000)}\n\`\`\`\n\nПомоги с этим файлом.`,
      );
    };
    r.readAsText(file);
  };

  const quickTools = [
    {
      label: 'Написать код',
      run: () => {
        setDraft('Напиши код для: ');
        setTimeout(() => (document.querySelector('.nx-composer input') as HTMLInputElement | null)?.focus(), 40);
      },
    },
    {
      label: 'Объяснить концепт',
      run: () => {
        setDraft('Объясни мне сложную концепцию простыми словами: ');
        setTimeout(() => (document.querySelector('.nx-composer input') as HTMLInputElement | null)?.focus(), 40);
      },
    },
    { label: 'Обработать файл', run: () => fileRef.current?.click() },
    { label: 'Доступ к инструментам', run: () => nav('/tools') },
  ];

  const recentProjects = useMemo(() => {
    const chatItems = threads.slice(0, 2).map((t) => ({
      key: `chat-${t.id}`,
      title: t.title,
      time: t.updatedAt,
      icon: Briefcase,
      open: () => {
        useChats.getState().setActive(t.id);
        nav('/chat');
      },
      remove: () => removeThread(t.id),
    }));
    const fileItems = recent.slice(0, 2).map((f) => ({
      key: `file-${f.path}`,
      title: f.name,
      time: f.mtime,
      icon: /\.(html?|js|jsx|ts|tsx|py|json|css|md)$/i.test(f.name) ? FileCode2 : FileText,
      open: () => nav('/code'),
      remove: undefined as undefined | (() => void),
    }));
    return [...fileItems, ...chatItems].sort((a, b) => b.time - a.time).slice(0, 2);
  }, [threads, recent, nav, removeThread]);

  /* ------- real stats ------- */
  const today = useMemo(() => {
    const start = new Date();
    start.setHours(0, 0, 0, 0);
    const todayCount = logs.filter((l) => l.ts >= start.getTime() && l.status === 'ok').length;
    const yStart = start.getTime() - 24 * 3600 * 1000;
    const yesterdayCount = logs.filter((l) => l.ts >= yStart && l.ts < start.getTime() && l.status === 'ok').length;
    const ok = logs.filter((l) => l.status === 'ok').length;
    const total = logs.length;
    const stability = total ? (ok / total) * 100 : 100;
    const trend = yesterdayCount > 0 ? ((todayCount - yesterdayCount) / yesterdayCount) * 100 : todayCount > 0 ? 100 : 0;
    // per-day ok-requests over the last 14 days (real sparkline data)
    const days = Array.from({ length: 14 }, (_, i) => {
      const dayStart = start.getTime() - (13 - i) * 24 * 3600 * 1000;
      const dayEnd = dayStart + 24 * 3600 * 1000;
      return logs.filter((l) => l.ts >= dayStart && l.ts < dayEnd && l.status === 'ok').length;
    });
    return { todayCount, trend, stability, days };
  }, [logs]);

  const uptime = health?.uptime ?? 0;

  const quickActions = [
    { id: 'new', label: 'Новый проект', icon: Rocket, tone: 'purple', run: () => nav('/code') },
    { id: 'open', label: 'Открыть проект', icon: FolderOpen, tone: 'orange', run: () => nav('/files') },
    { id: 'templates', label: 'Шаблоны', icon: WandSparkles, tone: 'purple', run: () => nav('/tools/prompts') },
    { id: 'settings', label: 'Настройки', icon: Settings, tone: 'purple', run: () => nav('/settings') },
    { id: 'stats', label: 'Статистика', icon: BarChart3, tone: 'purple', run: () => setProfileOpen(true) },
    { id: 'plugins', label: 'Плагины', icon: Puzzle, tone: 'purple', run: () => nav('/tools/services') },
  ];

  return (
    <>
      {/* ---------- top bar ---------- */}
      <header className="flex items-center gap-4 px-7 h-[79px] pt-[6px] flex-none">
        <button
          className="flex items-center gap-3 h-[54px] flex-1 max-w-[600px] px-5 rounded-full border border-[var(--color-line)] bg-[rgba(255,255,255,0.035)] hover:bg-[rgba(255,255,255,0.06)] transition-colors text-[var(--color-ink-3)]"
          onClick={() => setPaletteOpen(true)}
        >
          <Search size={17} />
          <span className="flex-1 text-left text-[14.5px]">Поиск по платформе...</span>
          <kbd className="text-[11.5px] px-2 py-1 rounded-md border border-[var(--color-line)] bg-[rgba(255,255,255,0.04)]">
            Ctrl + K
          </kbd>
        </button>
        <button
          className="flex-none h-[54px] px-6 rounded-full text-[15.5px] font-bold text-white flex items-center gap-2.5 transition-transform hover:scale-[1.03] active:scale-[0.99]"
          style={{
            background: 'linear-gradient(135deg, #ff9a2e, #ff6a00)',
            boxShadow: '0 12px 32px -12px rgba(255,122,26,0.9), inset 0 1px 0 rgba(255,255,255,0.25)',
          }}
          onClick={() => nav('/chat')}
        >
          <Sparkles size={19} /> AI Чат
        </button>
        <div className="ml-auto" style={{ width: 232 }} />
      </header>

      {/* ---------- content ---------- */}
      <div className="flex-1 overflow-y-auto pl-[46px] pr-[30px] pb-6">
        {/* hero */}
        <div className="relative flex items-center gap-6 pt-1 pb-[18px]">
          <div className="min-w-0 relative max-w-[62%]">
            <div
              className="inline-flex items-center gap-2.5 h-9 px-4 rounded-full text-[13.5px] font-semibold mb-5"
              style={{
                color: '#fff',
                background: 'rgba(255,255,255,0.05)',
                border: '1px solid var(--color-line-strong)',
              }}
            >
              <Sparkles size={14} style={{ color: 'var(--accent)' }} /> Добро пожаловать!
            </div>
            <h1 className="text-[44px] leading-[1.05] font-extrabold tracking-[-0.025em]">
              Привет,{' '}
              <span
                style={{
                  background: 'linear-gradient(120deg, #ffb347, #ff8500 60%, #ff6a00)',
                  WebkitBackgroundClip: 'text',
                  backgroundClip: 'text',
                  color: 'transparent',
                }}
              >
                {name}!
              </span>
            </h1>
            <p className="text-[15.5px] text-[var(--color-ink-2)] mt-2">Ваш личный помощник для работы с ИИ</p>
          </div>
          <div className="ml-auto flex-none hidden md:flex justify-center items-center" style={{ width: 170 }}>
            <ClaudeMark size={92} />
          </div>
        </div>

        {/* ---------- stats ---------- */}
        <div className="grid grid-cols-2 xl:grid-cols-4 gap-[14px] mb-[16px]">
          <div className="nx-stat">
            <div className="flex items-center gap-3">
              <span className="nx-stat-icon" style={{ background: 'rgba(167,139,250,0.13)', color: PURPLE }}>
                <BarChart3 size={19} />
              </span>
              <span className="nx-stat-label">Всего запросов</span>
            </div>
            <div className="flex items-end justify-between gap-2 mt-3">
              <span className="nx-stat-value">{stats ? fmtNum(stats.requests) : '—'}</span>
              {today.todayCount > 0 && (
                <span className="nx-trend mb-1"><TrendingUp size={11} /> +{Math.round(today.trend)}%</span>
              )}
            </div>
            <div className="text-[11.5px] text-[var(--color-ink-3)] mt-1.5">Сегодня: {fmtNum(today.todayCount)}</div>
            <Sparkline data={today.days.length ? today.days : makeSeries(1, 14, 15, 40)} stroke={PURPLE} className="nx-sparkline" />
          </div>

          <div className="nx-stat">
            <div className="flex items-center gap-3">
              <span className="nx-stat-icon" style={{ background: 'rgba(255,179,71,0.13)', color: ORANGE }}>
                <FolderOpen size={19} />
              </span>
              <span className="nx-stat-label">Проектов</span>
            </div>
            <div className="flex items-end justify-between gap-2 mt-3">
              <span className="nx-stat-value">{files === null ? '—' : fmtNum(files)}</span>
            </div>
            <div className="text-[11.5px] text-[var(--color-ink-3)] mt-1.5">в рабочей области</div>
            <Sparkline data={makeSeries(3, 14, 25, 50)} stroke={ORANGE} className="nx-sparkline" />
          </div>

          <div className="nx-stat">
            <div className="flex items-center gap-3">
              <span className="nx-stat-icon" style={{ background: 'rgba(167,139,250,0.13)', color: PURPLE }}>
                <Clock size={19} />
              </span>
              <span className="nx-stat-label">Время работы</span>
            </div>
            <div className="flex items-end justify-between gap-2 mt-3">
              <span className="nx-stat-value">{formatUptime(uptime)}</span>
            </div>
            <div className="text-[11.5px] text-[var(--color-ink-3)] mt-1.5">с момента включения</div>
            <Sparkline data={makeSeries(5, 14, 18, 45)} stroke={PURPLE} className="nx-sparkline" />
          </div>

          <div className="nx-stat">
            <div className="flex items-center gap-3">
              <span className="nx-stat-icon" style={{ background: 'rgba(255,179,71,0.13)', color: ORANGE }}>
                <ShieldCheck size={19} />
              </span>
              <span className="nx-stat-label">Стабильность</span>
            </div>
            <div className="flex items-end gap-2 mt-3">
              <span className="nx-stat-value">{today.stability.toFixed(1)}%</span>
              {today.stability >= 99 && <span className="mb-1.5 w-2.5 h-2.5 rounded-full" style={{ background: 'var(--color-ok)', boxShadow: '0 0 8px rgba(34,197,94,0.9)' }} />}
            </div>
            <div className="text-[11.5px] text-[var(--color-ink-3)] mt-1.5">успешных ответов</div>
          </div>
        </div>

        {/* ---------- quick actions + recent ---------- */}
        <div className="grid grid-cols-1 xl:grid-cols-[698fr_560fr] gap-[24px] mb-6">
          {/* quick actions */}
          <div className="nx-card p-5">
            <div className="flex items-center justify-between mb-3">
              <div className="flex items-center gap-2.5 font-bold text-[18px]">
                <Zap size={20} className="text-[var(--accent)]" fill="currentColor" /> Быстрые действия
              </div>
              <span className="text-[12px] text-[var(--color-ink-3)]">6 инструментов</span>
            </div>
            <div className="grid grid-cols-3 gap-2.5">
              {quickActions.map((a) => (
                <button
                  key={a.id}
                  className="nx-tile"
                  onClick={a.run}
                  title={a.label}
                >
                  <span
                    className="nx-tile-icon"
                    style={
                      a.tone === 'orange'
                        ? { background: 'rgba(255,150,30,0.16)', color: '#ffb347', boxShadow: 'inset 0 0 0 1px rgba(255,150,30,0.22)' }
                        : { background: 'rgba(139,92,246,0.16)', color: '#a78bfa', boxShadow: 'inset 0 0 0 1px rgba(139,92,246,0.24)' }
                    }
                  >
                    <a.icon size={20} strokeWidth={2.2} />
                  </span>
                  <span className="nx-tile-label">{a.label}</span>
                </button>
              ))}
            </div>
            <div className="mt-4 flex items-center gap-2.5 text-[12.5px] text-[var(--color-ink-3)]">
              <Activity size={15} className="text-[var(--color-ink-3)]" />
              Личный помощник для работы с ИИ — нажмите «AI Чат», чтобы начать.
            </div>
          </div>

          {/* recent */}
          <div className="nx-card p-5">
            <div className="flex items-center justify-between mb-4">
              <div className="flex items-center gap-2.5 font-semibold text-[17px]">
                <Clock size={20} className="text-[var(--color-ink-2)]" /> Недавние проекты
              </div>
              <button className="text-[14px] text-[var(--color-ink-2)] hover:text-white flex items-center gap-1.5" onClick={() => nav('/code')}>
                Все проекты <ArrowRight size={15} />
              </button>
            </div>
            <div className="space-y-1.5 relative">
              {recentProjects.length === 0 && (
                <div className="py-8 text-center text-[13.5px] text-[var(--color-ink-3)]">
                  Проекты появятся здесь после работы в Code Studio
                </div>
              )}
              {recentProjects.map((r) => (
                <div
                  key={r.key}
                  className="flex items-center gap-4 px-2.5 py-[8px] rounded-xl hover:bg-[rgba(255,255,255,0.04)] transition-colors group"
                >
                  <span
                    className="w-[44px] h-[44px] rounded-lg grid place-items-center flex-none"
                    style={{
                      background: 'rgba(255,255,255,0.05)',
                      border: '1px solid var(--color-line)',
                      color: 'var(--accent)',
                    }}
                  >
                    <r.icon size={19} />
                  </span>
                  <button className="flex-1 min-w-0 text-left" onClick={r.open}>
                    <div className="text-[15px] font-semibold truncate">{r.title}</div>
                    <div className="text-[13px] text-[var(--color-ink-3)]">{timeAgo(r.time)}</div>
                  </button>
                  <div className="relative">
                    <button
                      className="w-8 h-8 rounded-lg grid place-items-center text-[var(--color-ink-3)] hover:bg-[rgba(255,255,255,0.08)] hover:text-white"
                      data-pop={`home-recent:${r.key}`}
                      aria-expanded={menuFor === r.key}
                      onClick={(e) => usePopoverStore.getState().toggle(`home-recent:${r.key}`, e.currentTarget)}
                    >
                      <MoreVertical size={17} />
                    </button>
                    {menuFor === r.key && (
                      <PopoverPanel
                        id={`home-recent:${r.key}`}
                        closing={closingPop === `home-recent:${r.key}`}
                        onClose={() => usePopoverStore.getState().close()}
                        align="right"
                        side="bottom"
                        width={176}
                        className="p-1 text-[13px]"
                      >
                        <button
                          className="w-full text-left px-3 h-9 rounded-lg hover:bg-[rgba(255,255,255,0.06)] flex items-center gap-2"
                          onClick={() => {
                            r.open();
                            usePopoverStore.getState().close();
                          }}
                        >
                          <FolderOpen size={14} /> Открыть
                        </button>
                        {r.remove && (
                          <button
                            className="w-full text-left px-3 h-9 rounded-lg hover:bg-[rgba(239,68,68,0.12)] text-[var(--color-err)] flex items-center gap-2"
                            onClick={() => {
                              r.remove?.();
                              usePopoverStore.getState().close();
                              toast('Чат удалён', 'ok');
                            }}
                          >
                            <Trash2 size={14} /> Удалить
                          </button>
                        )}
                      </PopoverPanel>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* ---------- inline AI answer ---------- */}
        {(answer || streaming || answerError) && (
          <div className="pl-[46px] pr-[30px] mt-1 flex-none">
            <div className="nx-card overflow-hidden" style={{ maxHeight: '46vh', display: 'flex', flexDirection: 'column' }}>
              <div className="flex items-center gap-2 px-4 h-11 border-b border-[var(--color-line)] flex-none">
                <Sparkles size={15} className="text-[var(--accent)] flex-none" />
                <span className="text-[12px] font-semibold whitespace-nowrap">Ответ ИИ</span>
                <span className="text-[11px] text-[var(--color-ink-3)] truncate max-w-[420px]">{answerQuery}</span>
                {streaming ? (
                  <span className="ml-auto flex items-center gap-2 text-[11px] text-[var(--color-ink-3)] whitespace-nowrap">
                    <span className="nx-typing-dot" /> пишу ответ…
                  </span>
                ) : (
                  <button
                    className="ml-auto nx-icon-btn"
                    style={{ width: 28, height: 28 }}
                    title="Скрыть ответ"
                    onClick={() => { abortRef.current?.abort(); setAnswer(''); setAnswerQuery(''); setAnswerError(null); setStreaming(false); }}
                  >
                    <X size={14} />
                  </button>
                )}
              </div>
              <div className="overflow-y-auto px-4 py-3.5 text-[14px]">
                {answerError && (
                  <div className="text-[13px] text-[#fca5a5]">{answerError}</div>
                )}
                {(answer || streaming) && !answerError && (
                  <div
                    className="nx-md leading-relaxed"
                    dangerouslySetInnerHTML={{ __html: mdToHtml(answer) }}
                  />
                )}
                {streaming && !answer && !answerError && (
                  <div className="text-[13.5px] text-[var(--color-ink-3)]">ИИ думает…</div>
                )}
              </div>
            </div>
          </div>
        )}

        {/* ---------- global composer ---------- */}
        <div className="pl-[46px] pr-[30px] pb-6 pt-[8px] flex-none">
          <div
            className="nx-card nx-composer flex items-center gap-2 pl-3.5 pr-3 pt-[11px] pb-[9px]"
          style={{
            borderRadius: 18,
            background: '#0a0a0a',
            boxShadow: '0 -20px 50px -30px rgba(0,0,0,0.9), 0 0 0 1px rgba(255,255,255,0.06)',
            backdropFilter: 'blur(8px)',
          }}
        >
          <span className="flex-none">
            <Avatar size={34} />
          </span>
          <input
            className="flex-1 bg-transparent outline-none text-[17px] placeholder:text-[var(--color-ink-2)] min-w-0 h-11"
            placeholder="Напиши свой запрос..."
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && !streaming && send()}
          />
          <input ref={fileRef} type="file" className="hidden" onChange={(e) => attachFile(e.target.files?.[0])} />
          <button className="nx-icon-btn" title="Прикрепить файл" onClick={() => fileRef.current?.click()}>
            <Paperclip size={20} />
          </button>
          <div className="relative">
            <button
              className="nx-icon-btn"
              title="Быстрые действия"
              data-pop="home-quick"
              aria-expanded={menuFor === 'quick'}
              onClick={(e) => usePopoverStore.getState().toggle('home-quick', e.currentTarget)}
            >
              <LayoutGrid size={20} />
            </button>
            {menuFor === 'quick' && (
              <PopoverPanel
                id="home-quick"
                closing={closingPop === 'home-quick'}
                onClose={() => usePopoverStore.getState().close()}
                align="right"
                side="top"
                width={240}
                className="p-1.5"
              >
                {quickTools.map((q) => (
                  <button
                    key={q.label}
                    className="w-full text-left px-3 h-10 rounded-lg text-[13.5px] hover:bg-[rgba(255,255,255,0.06)] flex items-center gap-2.5"
                    onClick={() => {
                      usePopoverStore.getState().close();
                      q.run();
                    }}
                  >
                    <Sparkles size={14} className="text-[var(--accent)]" /> {q.label}
                  </button>
                ))}
              </PopoverPanel>
            )}
          </div>
          <button
            className="nx-icon-btn"
            title="Настройки генерации"
            data-pop="home-gen"
            aria-expanded={genPop.isOpen}
            onClick={(e) => genPop.toggle(e.currentTarget)}
            style={genPop.isOpen ? { background: 'rgba(255,133,0,0.14)', color: 'var(--accent)' } : undefined}
          >
            <Settings size={20} />
          </button>
          {genPop.isOpen && (
            <PopoverPanel
              id="home-gen"
              closing={genPop.closing}
              onClose={genPop.close}
              side="top"
              align="right"
              width={320}
              title={<><Zap size={14} className="text-[var(--accent)]" /> Параметры генерации</>}
            >
              <div className="p-4 space-y-4">
                <label className="block">
                  <span className="text-[12.5px] text-[var(--color-ink-2)] flex justify-between mb-1.5">
                    Температура <b className="text-white">{gen.temperature.toFixed(2)}</b>
                  </span>
                  <input
                    type="range" min={0} max={2} step={0.05} value={gen.temperature}
                    className="w-full accent-[var(--accent)]"
                    onChange={(e) => setGen({ temperature: Number(e.target.value) })}
                  />
                </label>
                <label className="block">
                  <span className="text-[12.5px] text-[var(--color-ink-2)] flex justify-between mb-1.5">
                    Макс. токенов <b className="text-white">{gen.maxTokens}</b>
                  </span>
                  <input
                    type="range" min={256} max={8192} step={256} value={gen.maxTokens}
                    className="w-full accent-[var(--accent)]"
                    onChange={(e) => setGen({ maxTokens: Number(e.target.value) })}
                  />
                </label>
                <label className="block">
                  <span className="text-[12.5px] text-[var(--color-ink-2)] block mb-1.5">Системная инструкция</span>
                  <textarea
                    className="nx-input h-20 py-2 text-[13px]"
                    placeholder="Например: отвечай кратко и по делу"
                    value={gen.system}
                    onChange={(e) => setGen({ system: e.target.value })}
                  />
                </label>
              </div>
            </PopoverPanel>
          )}
          <div className="w-px h-10 bg-[rgba(255,255,255,0.35)] mx-1.5" />
          <ModelPicker value={model} onChange={(m) => { setModel(m); setDefaultModel(m); }} align="top" />
          {streaming ? (
            <StopButton onClick={() => { abortRef.current?.abort(); setStreaming(false); }} />
          ) : (
            <SendButton onClick={() => send()} disabled={!draft.trim()} title="Отправить" />
          )}
        </div>
      </div>
    </>
  );
}

function timeAgo(ts: number) {
  const s = Math.floor((Date.now() - ts) / 1000);
  if (s < 60) return 'только что';
  const m = Math.floor(s / 60);
  if (m < 60) return `${m} минут назад`;
  const h = Math.floor(m / 60);
  if (h < 24) return h === 1 ? 'час назад' : `${h} часа назад`;
  const d = Math.floor(h / 24);
  if (d === 1) return 'вчера';
  return `${d} дней назад`;
}
