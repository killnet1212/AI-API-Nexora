import { useState } from 'react';
import { useLocation } from 'react-router-dom';
import { Bell, ChevronDown, Sun, Moon } from 'lucide-react';
import { useProfile, useUi, type Notification } from '../../lib/store';
import { usePop } from '../../lib/popover';
import PopoverPanel from '../ui/PopoverPanel';

/** Bell + theme + avatar cluster rendered fixed at the top-right of every page shell. */
export default function TopBarActions() {
  const { pathname } = useLocation();
  const isHome = pathname === '/';
  const isChat = pathname === '/chat';
  const top = isHome ? 20 : isChat ? 18 : 26;
  const { setProfileOpen, notifications, readAll, motion, setMotion } = useUi();
  const name = useProfile((s) => s.name);
  const bellPop = usePop('bell');
  const unread = notifications.filter((n) => !n.read).length;

  return (
    <div
      className="fixed right-6 z-40 flex items-center gap-2.5"
      style={{ top, maxWidth: 'calc(100vw - 48px)' }}
    >
      {/* Bell */}
      <div className="relative flex-none">
        <button
          className="nx-top-btn relative"
          aria-label="Уведомления"
          title="Уведомления"
          data-pop="bell"
          aria-expanded={bellPop.isOpen}
          onClick={(e) => {
            const opening = !bellPop.isOpen;
            bellPop.toggle(e.currentTarget);
            if (opening) readAll();
          }}
          style={bellPop.isOpen ? { background: 'rgba(255,138,30,0.14)', color: 'var(--accent)' } : undefined}
        >
          <Bell size={20} />
          {unread > 0 && (
            <span className="nx-top-badge" aria-hidden>
              {unread}
            </span>
          )}
        </button>
        {bellPop.isOpen && (
          <PopoverPanel
            id="bell"
            closing={bellPop.closing}
            onClose={bellPop.close}
            title="Уведомления"
            meta={<span className="text-[11px] text-[var(--color-ink-3)] font-normal">{notifications.length}</span>}
            align="right"
            side="bottom"
            width={340}
            className="overflow-hidden"
            style={{ maxWidth: 'calc(100vw - 48px)' }}
          >
            <div className="max-h-[320px] overflow-y-auto">
              {notifications.length === 0 && (
                <div className="p-6 text-center text-[13px] text-[var(--color-ink-3)]">Пока нет уведомлений</div>
              )}
              {notifications.map((n) => (
                <div key={n.id} className="px-4 py-3 border-b border-[var(--color-line)] last:border-0 hover:bg-[rgba(255,255,255,0.03)]">
                  <div className="flex items-center gap-2">
                    <span
                      className="w-1.5 h-1.5 rounded-full flex-none"
                      style={{
                        background:
                          n.kind === 'ok' ? 'var(--color-ok)' : n.kind === 'error' ? 'var(--color-err)' : 'var(--accent)',
                      }}
                    />
                    <span className="text-[13px] font-medium">{n.title}</span>
                    <span className="ml-auto text-[10.5px] text-[var(--color-ink-3)] flex-none">{timeAgo(n.ts)}</span>
                  </div>
                  <div className="text-[12.5px] text-[var(--color-ink-2)] mt-1 leading-snug">{n.body}</div>
                </div>
              ))}
            </div>
          </PopoverPanel>
        )}
      </div>

      {/* Motion toggle pair: sun (on) / moon (off) */}
      <div className="flex-none flex items-center gap-1 rounded-full border border-[var(--color-line)] bg-[rgba(255,255,255,0.03)] p-1">
        <button
          className="nx-top-toggle"
          title="Анимации включены"
          aria-pressed={motion}
          onClick={() => setMotion(true)}
          style={motion ? { background: 'linear-gradient(135deg, var(--accent), var(--accent-2))', color: '#fff', boxShadow: '0 4px 14px -4px rgba(255,122,26,0.7)' } : undefined}
        >
          <Sun size={17} />
        </button>
        <button
          className="nx-top-toggle"
          title="Анимации выключены"
          aria-pressed={!motion}
          onClick={() => setMotion(false)}
          style={!motion ? { background: 'rgba(255,255,255,0.12)', color: '#c7c9d1' } : undefined}
        >
          <Moon size={16} />
        </button>
      </div>

      {/* Avatar button */}
      <button
        className="flex-none flex items-center gap-2 h-[46px] pl-[5px] pr-3 rounded-full border border-[var(--color-line)] bg-[rgba(255,255,255,0.03)] hover:bg-[rgba(255,255,255,0.06)] transition-colors"
        onClick={() => setProfileOpen(true)}
        title={`${name} — личный кабинет`}
      >
        <Avatar size={36} />
        <ChevronDown size={14} className="text-[var(--color-ink-3)]" />
      </button>
    </div>
  );
}

export function Avatar({ size = 34 }: { size?: number }) {
  const avatar = useProfile((s) => s.avatar);
  const name = useProfile((s) => s.name);
  const initial = (name || 'N').trim()[0]?.toUpperCase() || 'N';
  const [imgFailed, setImgFailed] = useState(false);
  const src = avatar || null;
  if (src && !imgFailed) {
    return (
      <img
        src={src}
        alt=""
        width={size}
        height={size}
        onError={() => setImgFailed(true)}
        className="rounded-full object-cover flex-none"
        style={{
          width: size,
          height: size,
          border: '1.5px solid rgba(255,255,255,0.16)',
          boxShadow: '0 2px 10px -2px rgba(0,0,0,0.6)',
        }}
      />
    );
  }
  return (
    <span
      className="rounded-full nx-avatar-init flex-none text-white"
      style={{
        width: size,
        height: size,
        fontSize: Math.round(size * 0.42),
        textShadow: '0 1px 2px rgba(0,0,0,0.5)',
        background: 'linear-gradient(135deg, #ff9a2e 0%, #7c3aed 130%)',
        border: '1.5px solid rgba(255,255,255,0.16)',
        boxShadow: '0 2px 10px -2px rgba(0,0,0,0.6)',
      }}
      aria-hidden
    >
      {initial}
    </span>
  );
}

export function timeAgo(ts: number) {
  const s = Math.floor((Date.now() - ts) / 1000);
  if (s < 60) return 'только что';
  const m = Math.floor(s / 60);
  if (m < 60) return `${m} мин назад`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h} ч назад`;
  const d = Math.floor(h / 24);
  return `${d} дн назад`;
}

export type { Notification };
