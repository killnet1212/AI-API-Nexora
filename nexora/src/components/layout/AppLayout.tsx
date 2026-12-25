import { useEffect, useRef, useState } from 'react';
import { NavLink, Outlet, useLocation } from 'react-router-dom';
import {
  Home,
  MessageSquareMore,
  PlugZap,
  Wrench,
  Code2,
  Bot,
  ChevronRight,
  Server,
  KeyRound,
  Activity,
  FolderOpen,
  Settings,
  PanelLeftClose,
  PanelLeftOpen,
} from 'lucide-react';
import TopBarActions from './TopBarActions';
import ContextMenu from '../ui/ContextMenu';
import CommandPalette from './CommandPalette';
import ProfileModal from '../profile/ProfileModal';
import Toasts from '../ui/Toasts';
import PinLock from '../security/PinLock';
import PopoverPanel from '../ui/PopoverPanel';
import { useUi } from '../../lib/store';
import { usePopoverGlobal, usePop } from '../../lib/popover';
import { apiGet } from '../../lib/api';

/* Основная навигация — порядок по дизайн-спецификации */
const NAV_MAIN = [
  { to: '/', label: 'Главная', icon: Home, end: true },
  { to: '/chat', label: 'AI Чат', icon: MessageSquareMore },
  { to: '/code', label: 'Код', icon: Code2 },
  { to: '/tools', label: 'Инструменты', icon: Wrench },
  { to: '/agent', label: 'Агенты', icon: Bot },
  { to: '/files', label: 'Файлы', icon: FolderOpen },
  { to: '/settings', label: 'Настройки', icon: Settings },
];

interface Health {
  ok: boolean;
  version: string;
  uptime: number;
  keys: number;
  providersConnected: number;
  live: boolean;
}

export default function AppLayout() {
  const { pathname } = useLocation();
  const isHome = pathname === '/';
  const isChat = pathname === '/chat';
  const setPaletteOpen = useUi((s) => s.setPaletteOpen);
  const notify = useUi((s) => s.notify);
  const motion = useUi((s) => s.motion);
  const [health, setHealth] = useState<Health | null>(null);
  const [collapsed, setCollapsed] = useState(
    () => typeof localStorage !== 'undefined' && localStorage.getItem('nexora:side') === '1',
  );

  /* Единая система выпадающих панелей: клик вне / Escape / взаимное исключение */
  usePopoverGlobal();
  const statusPop = usePop('side-status');

  /* Глобальный тумблер анимаций */
  useEffect(() => {
    document.documentElement.classList.toggle('nx-motion-off', !motion);
  }, [motion]);

  useEffect(() => {
    let alive = true;
    const load = () =>
      apiGet<Health>('/api/health')
        .then((h) => {
          if (!alive) return;
          setHealth((prev) => {
            if (prev && !prev.ok && h.ok) {
              notify({ title: 'Сервер снова на связи', kind: 'ok', body: 'Сервер Nexora восстановил работу.' });
            }
            return h;
          });
        })
        .catch(() => alive && setHealth((p) => ({ ...(p as any), ok: false, version: p?.version || '—', uptime: 0, keys: 0, providersConnected: 0, live: false })));
    load();
    const t = setInterval(load, 20000);
    return () => {
      alive = false;
      clearInterval(t);
    };
  }, [notify]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setPaletteOpen(true);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [setPaletteOpen]);

  /* Масштаб: интерфейс сделан под 100% — при изменении масштаба предупреждаем один раз */
  const zoomToastAt = useRef(0);
  const lastZoom = useRef(1);
  useEffect(() => {
    const vv = window.visualViewport;
    if (!vv) return;
    const check = () => {
      const scale = vv.scale || 1;
      const prev = lastZoom.current;
      lastZoom.current = scale;
      if (Math.abs(prev - scale) < 0.01) return;
      const pct = Math.round(scale * 100);
      if (Math.abs(pct - 100) >= 5) {
        const now = Date.now();
        if (now - zoomToastAt.current > 9000) {
          zoomToastAt.current = now;
          notify({
            title: 'Непропорциональный масштаб',
            kind: 'info',
            body: `Масштаб ${pct}% — интерфейс создан для 100% и может выглядеть не так красиво.`,
          });
        }
      }
    };
    vv.addEventListener('resize', check);
    window.addEventListener('resize', check);
    return () => {
      vv.removeEventListener('resize', check);
      window.removeEventListener('resize', check);
    };
  }, [notify]);

  const ok = health?.ok ?? false;

  const toggleSide = () => {
    setCollapsed((v) => {
      try {
        localStorage.setItem('nexora:side', v ? '0' : '1');
      } catch {
        /* localStorage недоступен */
      }
      return !v;
    });
  };

  return (
    <div className="h-full flex relative">
      <div className="nx-ambient" aria-hidden>
        <svg preserveAspectRatio="none" viewBox="0 0 1600 900">
          <defs>
            <linearGradient id="nx-grad-streak" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0" stopColor="#ff6a00" stopOpacity="0" />
              <stop offset="0.5" stopColor="#ff8a1e" />
              <stop offset="1" stopColor="#ffd7a1" stopOpacity="0.4" />
            </linearGradient>
          </defs>
          <path className="nx-streak nx-streak-c" d="M-100 780 C 300 700, 500 950, 900 820 S 1500 640, 1750 760" />
          <path className="nx-streak nx-streak-a" d="M-100 760 C 320 690, 520 930, 920 800 S 1520 620, 1750 740" />
          <path className="nx-streak nx-streak-b" d="M1750 140 C 1400 60, 1200 320, 820 200 S 240 40, -80 180" />
          <path className="nx-streak nx-streak-a" d="M1750 120 C 1420 40, 1180 300, 800 180 S 220 20, -80 160" opacity="0.5" />
        </svg>
      </div>
      <div className="nx-noise" aria-hidden />

      {/* ---------------- Sidebar ---------------- */}
      <aside className={`nx-sidebar flex flex-col relative z-30 flex-none ${collapsed ? 'collapsed' : ''}`}>
        {/* Логотип + название + подзаголовок + сворачивание */}
        <div className="group nx-side-head relative px-7 pt-[25px] pb-4 flex items-center gap-2.5">
          <span className="nx-side-logo flex-none grid place-items-center" style={{ width: 76, height: 52 }}>
            <img src="/nexora-sidebar-n.png" alt="Nexora" width={76} height={52} className="block" draggable={false} />
          </span>
          <span className="nx-side-label min-w-0 flex-1 leading-none">
            <span className="block text-[20px] leading-[24px] font-extrabold tracking-tight text-white whitespace-nowrap">Nexora AI</span>
            <span className="nx-side-tagline block text-[11px] leading-[14px] tracking-normal normal-case text-[var(--color-ink-3)] mt-[6px] whitespace-nowrap">
              Ultimate AI Platform
            </span>
          </span>
          <button
            className="nx-icon-btn nx-side-toggle absolute right-3 top-1/2 -translate-y-1/2 opacity-0 group-hover:opacity-100 focus:opacity-100"
            style={{ position: 'absolute', width: 30, height: 30, borderRadius: 8 }}
            onClick={toggleSide}
            title={collapsed ? 'Развернуть панель' : 'Свернуть панель'}
            aria-label={collapsed ? 'Развернуть боковую панель' : 'Свернуть боковую панель'}
          >
            {collapsed ? <PanelLeftOpen size={16} /> : <PanelLeftClose size={16} />}
          </button>
        </div>

        <nav
          className={`flex-1 space-y-1 overflow-y-auto ${
            isHome ? 'nav-home-route pl-4 pr-6 pt-[42px]' : isChat ? 'nav-chat-route pl-4 pr-6 pt-[57px]' : 'px-5 pt-[60px]'
          }`}
        >
          {NAV_MAIN.map((n) => (
            <NavLink key={n.to} to={n.to} end={n.end} title={collapsed ? n.label : undefined} className={({ isActive }) => `nx-nav-item ${n.to === '/' ? 'nav-home' : ''} ${isActive ? 'active' : ''}`}>
              <span className="nx-nav-icon"><n.icon size={22} /></span>
              <span className="nx-side-label truncate">{n.label}</span>
            </NavLink>
          ))}
        </nav>

        {/* Статус системы */}
        <div
          className={`nx-side-status relative pl-4 pr-3 pt-5 ${isHome ? 'pb-[30px]' : isChat ? 'pb-[70px]' : 'pb-20'}`}
          data-pop="side-status"
        >
          {statusPop.isOpen && (
            <PopoverPanel
              id="side-status"
              closing={statusPop.closing}
              onClose={statusPop.close}
              title={
                <>
                  <Server size={14} className="text-[var(--accent)]" /> Статус системы
                </>
              }
              align="left"
              side="top"
              style={{ left: 12, right: 12, bottom: 64, width: 'auto' }}
              className="p-0"
            >
              <div className="p-3.5 text-[12.5px] space-y-2.5">
                <Row icon={<Activity size={13} />} label="Сервер" value={ok ? 'онлайн' : 'недоступен'} ok={ok} />
                <Row icon={<KeyRound size={13} />} label="API-ключи" value={health ? String(health.keys) : '—'} />
                <Row icon={<PlugZap size={13} />} label="Провайдеры" value={health ? String(health.providersConnected) : '—'} />
                <Row icon={<Server size={13} />} label="Live Server" value={health?.live ? 'работает' : 'остановлен'} ok={health?.live} />
                <div className="text-[11px] text-[var(--color-ink-3)] pt-1 border-t border-[var(--color-line)]">
                  v{health?.version || '—'} · аптайм {formatUptime(health?.uptime || 0)}
                </div>
              </div>
            </PopoverPanel>
          )}
          <button
            className={`w-full flex items-center gap-4 pl-6 pr-7 rounded-xl border border-[var(--color-line)] bg-[#101010] hover:bg-[#181818] transition-colors text-left ${
              isHome ? 'h-[78px] pt-[10px]' : isChat ? 'h-[64px]' : 'h-[58px]'
            }`}
            data-pop="side-status"
            aria-expanded={statusPop.isOpen}
            onClick={(e) => statusPop.toggle(e.currentTarget)}
          >
            <span
              className="w-[19px] h-[19px] rounded-full flex-none"
              style={{
                background: ok ? 'var(--color-ok)' : 'var(--color-err)',
                boxShadow: `0 0 10px ${ok ? 'rgba(34,197,94,0.9)' : 'rgba(239,68,68,0.9)'}`,
              }}
            />
            <span className="flex-1 min-w-0 nx-side-status-text">
              <span className="block text-[14px] font-semibold leading-[16px]">Система</span>
              <span className="block text-[12.5px] text-[var(--color-ink-3)] leading-[16px]">
                {ok ? 'в порядке' : 'недоступна'}
              </span>
            </span>
            <ChevronRight size={15} className="text-[var(--color-ink-3)] nx-side-status-text" />
          </button>
        </div>
      </aside>

      {/* ---------------- Main ---------------- */}
      <div
        className={`flex-1 min-w-0 flex flex-col relative z-10 ${
          pathname === '/' || pathname === '/chat' ? '' : 'pt-[68px]'
        }`}
      >
        <Outlet key={pathname} />
      </div>

      <CommandPalette />
      <ProfileModal />
      <Toasts />
      <TopBarActions />
      <ContextMenu />
      <PinLock />
    </div>
  );
}

function Row({ icon, label, value, ok }: { icon: React.ReactNode; label: string; value: string; ok?: boolean }) {
  return (
    <div className="flex items-center gap-2 text-[var(--color-ink-2)]">
      <span className="text-[var(--color-ink-3)]">{icon}</span>
      <span className="flex-1">{label}</span>
      <span
        className="font-medium"
        style={{ color: ok === undefined ? 'var(--color-ink)' : ok ? 'var(--color-ok)' : 'var(--color-err)' }}
      >
        {value}
      </span>
    </div>
  );
}

function formatUptime(s: number) {
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  if (h > 0) return `${h} ч ${m} мин`;
  if (m > 0) return `${m} мин`;
  return `${Math.floor(s)} с`;
}
