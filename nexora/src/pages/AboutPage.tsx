import { useEffect, useState } from 'react';
import { Cpu, Layers, ShieldCheck, Zap, ExternalLink } from 'lucide-react';
import { Logo3D, LogoMark } from '../components/logo/NexoraLogo';
import { apiGet } from '../lib/api';

const STACK = [
  ['React 18', 'UI-библиотека'],
  ['TypeScript 5.9', 'Строгая типизация'],
  ['Vite 6', 'Сборка и dev-сервер'],
  ['Tailwind CSS 4', 'Дизайн-система'],
  ['CodeMirror 6', 'Редактор кода'],
  ['Express 4', 'Сервер API и прокси'],
  ['Zustand', 'Состояние приложения'],
  ['Lucide', 'Иконки'],
];

const FEATURES = [
  { icon: Zap, t: 'Единый API-слой', d: 'Ключи 20+ провайдеров, проверка подключения, прокси и стриминг ответов' },
  { icon: Layers, t: 'Code Studio', d: 'Дерево файлов, редактор с подсветкой, терминал и Live Server' },
  { icon: ShieldCheck, t: 'Безопасность', d: 'Секреты только на сервере, PIN-блокировка, разрешения для агента' },
  { icon: Cpu, t: 'Агент с инструментами', d: 'Реальные файлы, команды и память в режиме команды' },
];

export default function AboutPage() {
  const [health, setHealth] = useState<{ version: string; uptime: number } | null>(null);

  useEffect(() => {
    apiGet('/api/health').then(setHealth).catch(() => setHealth(null));
  }, []);

  return (
    <div className="flex-1 overflow-y-auto px-7 pb-12 pt-6">
      <div className="max-w-[980px] mx-auto">
        {/* hero */}
        <div className="nx-card p-8 flex flex-col md:flex-row items-center gap-8 mb-6 relative overflow-hidden"
          style={{ background: 'linear-gradient(120deg, rgba(24,18,10,0.9), rgba(14,14,17,0.95) 60%)' }}
        >
          <Logo3D size={210} withOrbit />
          <div className="flex-1 text-center md:text-left">
            <div className="flex items-center justify-center md:justify-start gap-3">
              <LogoMark size={40} />
              <span className="text-[30px] font-extrabold tracking-tight">
                Nexora <span style={{ color: 'var(--accent)' }}>AI</span>
              </span>
            </div>
            <div className="text-[13px] tracking-[0.3em] uppercase text-[var(--color-ink-3)] mt-2">
              Ultimate AI Platform · v{health?.version || '1.0.0'}
            </div>
            <p className="text-[15px] text-[var(--color-ink-2)] mt-4 leading-relaxed max-w-[520px]">
              Рабочая станция для работы с ИИ: чат с любыми моделями, управление API-ключами, редактор кода
              с Live Server, универсальный агент с реальными инструментами и центр безопасности.
              Всё работает локально — ваши ключи и данные не покидают устройство.
            </p>
            <div className="flex flex-wrap gap-2.5 justify-center md:justify-start mt-5">
              <span className="nx-chip">Think. Create. Innovate.</span>
              <span className="nx-chip">20+ провайдеров</span>
              <span className="nx-chip">Стриминг ответов</span>
            </div>
          </div>
        </div>

        {/* features */}
        <div className="grid sm:grid-cols-2 gap-4 mb-6">
          {FEATURES.map((f, i) => (
            <div key={f.t} className="nx-card nx-card-hover p-5" style={{ animation: `nx-fade 0.35s ${i * 0.05}s both` }}>
              <span
                className="w-10 h-10 rounded-xl grid place-items-center"
                style={{ background: 'rgba(255,138,30,0.12)', border: '1px solid rgba(255,138,30,0.28)', color: 'var(--accent)' }}
              >
                <f.icon size={19} />
              </span>
              <div className="font-bold text-[15.5px] mt-3.5">{f.t}</div>
              <div className="text-[13.5px] text-[var(--color-ink-2)] mt-1.5 leading-snug">{f.d}</div>
            </div>
          ))}
        </div>

        {/* stack */}
        <div className="nx-card p-6 mb-6">
          <div className="text-[16px] font-bold mb-4">Технологический стек</div>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
            {STACK.map(([name, role]) => (
              <div key={name} className="px-3.5 py-3 rounded-xl border border-[var(--color-line)] bg-[rgba(255,255,255,0.025)]">
                <div className="text-[13.5px] font-semibold">{name}</div>
                <div className="text-[12px] text-[var(--color-ink-3)] mt-0.5">{role}</div>
              </div>
            ))}
          </div>
        </div>

        {/* system */}
        <div className="nx-card p-6">
          <div className="text-[16px] font-bold mb-4">О системе</div>
          <div className="grid sm:grid-cols-3 gap-4 text-[13.5px]">
            <div>
              <div className="text-[var(--color-ink-3)] text-[12.5px]">Версия</div>
              <div className="font-semibold mt-1">{health?.version || '—'}</div>
            </div>
            <div>
              <div className="text-[var(--color-ink-3)] text-[12.5px]">Аптайм сервера</div>
              <div className="font-semibold mt-1">
                {health ? `${Math.floor(health.uptime / 60)} мин ${health.uptime % 60} с` : '—'}
              </div>
            </div>
            <div>
              <div className="text-[var(--color-ink-3)] text-[12.5px]">Платформа</div>
              <div className="font-semibold mt-1">{navigator.platform || 'web'}</div>
            </div>
          </div>
          <div className="mt-5 pt-4 border-t border-[var(--color-line)] flex flex-wrap items-center gap-4 text-[13px] text-[var(--color-ink-2)]">
            <span className="flex items-center gap-2">
              <LogoMark size={20} /> © 2026 Nexora AI
            </span>
            <a className="flex items-center gap-1.5 hover:text-white" href="https://openrouter.ai/docs" target="_blank" rel="noreferrer">
              Документация API <ExternalLink size={13} />
            </a>
            <span className="text-[var(--color-ink-3)]">Сделано с акцентом на приватность и контроль</span>
          </div>
        </div>
      </div>
    </div>
  );
}
