import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Search, MessageCircle, Home, PlugZap, Wrench, Code2, Bot, ShieldCheck, Info, Sparkles } from 'lucide-react';
import { useChats, useUi, useLibrary } from '../../lib/store';
import { PROVIDERS } from '../../lib/providers';

interface Entry {
  id: string;
  label: string;
  hint?: string;
  group: string;
  icon: React.ReactNode;
  run: () => void;
}

export default function CommandPalette() {
  const { paletteOpen, setPaletteOpen, toast } = useUi();
  const nav = useNavigate();
  const threads = useChats((s) => s.threads);
  const prompts = useLibrary((s) => s.prompts);
  const [q, setQ] = useState('');
  const [idx, setIdx] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (paletteOpen) {
      setQ('');
      setIdx(0);
      setTimeout(() => inputRef.current?.focus(), 30);
    }
  }, [paletteOpen]);

  const entries = useMemo<Entry[]>(() => {
    const go = (path: string) => () => {
      setPaletteOpen(false);
      nav(path);
    };
    const base: Entry[] = [
      { id: 'n-home', label: 'Главная', group: 'Разделы', icon: <Home size={16} />, run: go('/') },
      { id: 'n-chat', label: 'AI Чат', group: 'Разделы', icon: <MessageCircle size={16} />, run: go('/chat') },
      { id: 'n-api', label: 'API Manager', group: 'Разделы', icon: <PlugZap size={16} />, run: go('/api-manager') },
      { id: 'n-tools', label: 'Инструменты', group: 'Разделы', icon: <Wrench size={16} />, run: go('/tools') },
      { id: 'n-code', label: 'Code Studio', group: 'Разделы', icon: <Code2 size={16} />, run: go('/code') },
      { id: 'n-agent', label: 'Универсальный агент', group: 'Разделы', icon: <Bot size={16} />, run: go('/agent') },
      { id: 'n-sec', label: 'Центр безопасности', group: 'Разделы', icon: <ShieldCheck size={16} />, run: go('/security') },
      { id: 'n-about', label: 'О программе', group: 'Разделы', icon: <Info size={16} />, run: go('/about') },
      ...PROVIDERS.slice(0, 10).map((p) => ({
        id: `p-${p.id}`,
        label: p.name,
        hint: 'провайдер',
        group: 'Провайдеры',
        icon: <PlugZap size={16} />,
        run: go('/api-manager'),
      })),
      ...threads.slice(0, 12).map((t) => ({
        id: `t-${t.id}`,
        label: t.title,
        hint: 'чат',
        group: 'История',
        icon: <MessageCircle size={16} />,
        run: () => {
          setPaletteOpen(false);
          useChats.getState().setActive(t.id);
          nav('/chat');
        },
      })),
      ...prompts.slice(0, 8).map((p) => ({
        id: `pr-${p.id}`,
        label: p.title,
        hint: 'промпт',
        group: 'Промты',
        icon: <Sparkles size={16} />,
        run: () => {
          setPaletteOpen(false);
          toast(`Промпт «${p.title}» — откройте его в Инструментах → Промты`, 'info');
          nav('/tools/prompts');
        },
      })),
    ];
    const query = q.trim().toLowerCase();
    return query ? base.filter((e) => e.label.toLowerCase().includes(query)) : base;
  }, [q, threads, prompts, nav, setPaletteOpen, toast]);

  useEffect(() => setIdx(0), [q]);

  if (!paletteOpen) return null;

  const onKey = (e: React.KeyboardEvent) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setIdx((i) => Math.min(i + 1, entries.length - 1));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setIdx((i) => Math.max(i - 1, 0));
    } else if (e.key === 'Enter') {
      e.preventDefault();
      entries[idx]?.run();
    } else if (e.key === 'Escape') {
      setPaletteOpen(false);
    }
  };

  let lastGroup = '';

  return (
    <div
      className="fixed inset-0 z-[95] flex items-start justify-center pt-[14vh] px-4"
      onMouseDown={(e) => e.target === e.currentTarget && setPaletteOpen(false)}
    >
      <div className="absolute inset-0 bg-black/70 backdrop-blur-[3px]" />
      <div
        className="relative w-full max-w-[620px] nx-pop-in nx-card overflow-hidden"
        style={{ boxShadow: '0 40px 100px -30px rgba(0,0,0,0.95)' }}
      >
        <div className="flex items-center gap-3 px-4 h-14 border-b border-[var(--color-line)]">
          <Search size={18} className="text-[var(--color-ink-3)]" />
          <input
            ref={inputRef}
            value={q}
            onChange={(e) => setQ(e.target.value)}
            onKeyDown={onKey}
            placeholder="Поиск по платформе..."
            className="flex-1 bg-transparent outline-none text-[15px] placeholder:text-[var(--color-ink-3)]"
          />
          <kbd className="text-[11px] px-1.5 py-0.5 rounded border border-[var(--color-line)] text-[var(--color-ink-3)]">
            Esc
          </kbd>
        </div>
        <div ref={listRef} className="max-h-[50vh] overflow-y-auto py-2">
          {entries.length === 0 && (
            <div className="py-10 text-center text-[13.5px] text-[var(--color-ink-3)]">Ничего не найдено</div>
          )}
          {entries.map((e, i) => {
            const header = e.group !== lastGroup ? ((lastGroup = e.group), e.group) : null;
            return (
              <div key={e.id}>
                {header && (
                  <div className="px-4 pt-2.5 pb-1 text-[10.5px] font-semibold tracking-[0.14em] uppercase text-[#55555f]">
                    {header}
                  </div>
                )}
                <button
                  className={`w-full flex items-center gap-3 px-4 h-10 text-left text-[13.5px] transition-colors ${
                    i === idx ? 'bg-[rgba(255,138,30,0.12)] text-white' : 'text-[var(--color-ink-2)] hover:bg-[rgba(255,255,255,0.04)]'
                  }`}
                  onMouseEnter={() => setIdx(i)}
                  onClick={e.run}
                >
                  <span className={i === idx ? 'text-[var(--accent)]' : 'text-[var(--color-ink-3)]'}>{e.icon}</span>
                  <span className="flex-1 truncate">{e.label}</span>
                  {e.hint && <span className="text-[11px] text-[var(--color-ink-3)]">{e.hint}</span>}
                </button>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
