import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Settings,
  Sparkles,
  User,
  PlugZap,
  ShieldCheck,
  Info,
  Server,
  ChevronRight,
  Gauge,
} from 'lucide-react';
import { useProfile, useUi } from '../lib/store';
import { Avatar } from '../components/layout/TopBarActions';
import { apiGet } from '../lib/api';

interface Health {
  ok: boolean;
  version: string;
  uptime: number;
  keys: number;
  providersConnected: number;
  live: boolean;
}

/** Настройки — глобальные параметры интерфейса и быстрый доступ к разделам. */
export default function SettingsPage() {
  const motion = useUi((s) => s.motion);
  const setMotion = useUi((s) => s.setMotion);
  const setProfileOpen = useUi((s) => s.setProfileOpen);
  const name = useProfile((s) => s.name);
  const [health, setHealth] = useState<Health | null>(null);

  useEffect(() => {
    apiGet<Health>('/api/health')
      .then(setHealth)
      .catch(() => setHealth(null));
  }, []);

  return (
    <div className="flex-1 overflow-y-auto px-7 pb-10 pt-6">
      <div className="max-w-[860px]">
        <div className="flex items-center gap-3.5 mb-6">
          <span
            className="w-12 h-12 rounded-xl grid place-items-center"
            style={{ background: 'rgba(255,133,0,0.12)', border: '1px solid rgba(255,133,0,0.3)', color: 'var(--accent)' }}
          >
            <Settings size={24} />
          </span>
          <div>
            <h1 className="text-[30px] font-extrabold tracking-tight leading-none">Настройки</h1>
            <p className="text-[13.5px] text-[var(--color-ink-2)] mt-1.5">
              Интерфейс, профиль и параметры приложения
            </p>
          </div>
        </div>

        {/* Интерфейс */}
        <Section
          title="Интерфейс"
          icon={<Sparkles size={16} />}
          sub="Внешний вид и анимации Nexora AI"
        >
          <div className="flex items-center gap-4">
            <div className="flex-1">
              <div className="text-[13.5px] font-medium">Анимации интерфейса</div>
              <div className="text-[12.5px] text-[var(--color-ink-3)] mt-0.5">
                Плавные появления и закрытия панелей, переходы и наведение. При первом запуске
                учитывается системная настройка «уменьшить движение» (Windows).
              </div>
            </div>
            <button
              className={`nx-switch ${motion ? 'on' : ''}`}
              role="switch"
              aria-checked={motion}
              aria-label="Анимации интерфейса"
              onClick={() => setMotion(!motion)}
            />
          </div>
        </Section>

        {/* Профиль */}
        <Section title="Профиль" icon={<User size={16} />} sub="Имя и аватар в Nexora AI">
          <div className="flex items-center gap-3.5">
            <Avatar size={46} />
            <div className="flex-1 min-w-0">
              <div className="text-[14px] font-semibold truncate">{name || 'Пользователь'}</div>
              <div className="text-[12.5px] text-[var(--color-ink-3)]">Личный кабинет Nexora AI</div>
            </div>
            <button className="nx-btn" onClick={() => setProfileOpen(true)}>
              Открыть кабинет <ChevronRight size={14} />
            </button>
          </div>
        </Section>

        {/* Приложение */}
        <Section title="Приложение" icon={<Server size={16} />} sub="Состояние сервера и разделы Nexora AI">
          <div className="grid grid-cols-2 gap-2.5 mb-3">
            <InfoTile
              icon={<Server size={15} />}
              label="Сервер"
              value={health ? (health.ok ? 'онлайн' : 'недоступен') : '…'}
              ok={health?.ok}
            />
            <InfoTile
              icon={<Gauge size={15} />}
              label="Версия"
              value={health?.version ? `v${health.version}` : '…'}
            />
            <InfoTile
              icon={<PlugZap size={15} />}
              label="Провайдеры"
              value={health ? String(health.providersConnected) : '…'}
            />
            <InfoTile
              icon={<ShieldCheck size={15} />}
              label="API-ключи"
              value={health ? String(health.keys) : '…'}
            />
          </div>
          <div className="grid sm:grid-cols-3 gap-2.5">
            <Link className="nx-btn justify-between" to="/api-manager">
              <span className="flex items-center gap-2">
                <PlugZap size={15} /> API Manager
              </span>
              <ChevronRight size={14} />
            </Link>
            <Link className="nx-btn justify-between" to="/security">
              <span className="flex items-center gap-2">
                <ShieldCheck size={15} /> Безопасность
              </span>
              <ChevronRight size={14} />
            </Link>
            <Link className="nx-btn justify-between" to="/about">
              <span className="flex items-center gap-2">
                <Info size={15} /> О программе
              </span>
              <ChevronRight size={14} />
            </Link>
          </div>
        </Section>
      </div>
    </div>
  );
}

function Section({
  title,
  sub,
  icon,
  children,
}: {
  title: string;
  sub: string;
  icon: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <div className="nx-card p-5 mb-4">
      <div className="flex items-center gap-2.5 mb-1">
        <span className="text-[var(--accent)]">{icon}</span>
        <h2 className="text-[15px] font-bold">{title}</h2>
      </div>
      <p className="text-[12.5px] text-[var(--color-ink-3)] mb-4">{sub}</p>
      {children}
    </div>
  );
}

function InfoTile({
  icon,
  label,
  value,
  ok,
}: {
  icon: React.ReactNode;
  label: string;
  value: string;
  ok?: boolean;
}) {
  return (
    <div
      className="rounded-xl px-3.5 py-3 flex items-center gap-2.5"
      style={{ background: '#181818', border: '1px solid var(--color-line)' }}
    >
      <span className="text-[var(--color-ink-3)]">{icon}</span>
      <span className="min-w-0">
        <span className="block text-[11.5px] text-[var(--color-ink-3)] leading-tight">{label}</span>
        <span
          className="block text-[13px] font-semibold leading-tight truncate"
          style={{ color: ok === undefined ? 'var(--color-ink)' : ok ? 'var(--color-ok)' : 'var(--color-err)' }}
        >
          {value}
        </span>
      </span>
    </div>
  );
}
