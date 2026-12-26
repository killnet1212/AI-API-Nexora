import { useEffect, useState } from 'react';
import {
  User, BarChart3, Wallet, Cpu, History, Palette, Settings2, Camera, Trash2, Save, Sparkles,
} from 'lucide-react';
import Modal from '../ui/Modal';
import { useProfile, useChats, useUi } from '../../lib/store';
import { apiGet, apiSend } from '../../lib/api';
import { AVATAR_PRESETS, BG_PRESETS } from '../../lib/presets';
import type { LogRow } from '../../lib/types';

interface Stats {
  requests: number;
  errors: number;
  tokensIn: number;
  tokensOut: number;
  byModel: { model: string; count: number; tokensIn: number; tokensOut: number }[];
  chats: number;
  messages: number;
}

const TABS = [
  { id: 'profile', label: 'Профиль', icon: User },
  { id: 'stats', label: 'Статистика', icon: BarChart3 },
  { id: 'billing', label: 'Расходы', icon: Wallet },
  { id: 'models', label: 'Использование моделей', icon: Cpu },
  { id: 'api', label: 'История API', icon: History },
  { id: 'appearance', label: 'Внешний вид', icon: Palette },
  { id: 'account', label: 'Настройки аккаунта', icon: Settings2 },
] as const;

type TabId = (typeof TABS)[number]['id'];

const ACCENTS: [string, string, string][] = [
  ['#ff8a1e', '#ff6a00', 'Оранжевый'],
  ['#ffb347', '#ff9a2e', 'Янтарный'],
  ['#f43f5e', '#e11d48', 'Красный'],
  ['#3b82f6', '#2563eb', 'Синий'],
  ['#22c55e', '#16a34a', 'Зелёный'],
  ['#a855f7', '#7c3aed', 'Фиолетовый'],
];

export default function ProfileModal() {
  const { profileOpen, setProfileOpen, toast } = useUi();
  const p = useProfile();
  const threads = useChats((s) => s.threads);
  const [tab, setTab] = useState<TabId>('profile');
  const [stats, setStats] = useState<Stats | null>(null);
  const [logs, setLogs] = useState<LogRow[]>([]);
  const [prices, setPrices] = useState({ in: '', out: '' });

  useEffect(() => {
    if (!profileOpen) return;
    apiGet<Stats>('/api/stats').then(setStats).catch(() => setStats(null));
    apiGet<{ rows: LogRow[] }>('/api/logs?limit=60').then((r) => setLogs(r.rows)).catch(() => setLogs([]));
    const saved = localStorage.getItem('nexora.prices');
    if (saved) setPrices(JSON.parse(saved));
  }, [profileOpen]);

  const savePrices = (next: { in: string; out: string }) => {
    setPrices(next);
    localStorage.setItem('nexora.prices', JSON.stringify(next));
  };

  const messages = threads.reduce((a, t) => a + t.messages.length, 0);

  return (
    <Modal
      open={profileOpen}
      onClose={() => setProfileOpen(false)}
      width={860}
      title={
        <span className="flex items-center gap-2">
          <span
            className="w-7 h-7 rounded-lg grid place-items-center text-white text-[13px] font-bold"
            style={{ background: 'linear-gradient(135deg, var(--accent), var(--accent-2))' }}
          >
            N
          </span>
          Личный кабинет
        </span>
      }
    >
      <div className="flex gap-5 min-h-[480px]">
        {/* left nav */}
        <nav className="w-[228px] flex-none space-y-1">
          {TABS.map((t) => (
            <button
              key={t.id}
              onClick={() => setTab(t.id)}
              className={`w-full flex items-center gap-2.5 px-3 h-10 rounded-lg text-[13.5px] text-left transition-colors ${
                tab === t.id
                  ? 'bg-[rgba(255,138,30,0.13)] text-white border border-[rgba(255,138,30,0.35)]'
                  : 'text-[var(--color-ink-2)] border border-transparent hover:bg-[rgba(255,255,255,0.05)]'
              }`}
            >
              <t.icon size={16} className={tab === t.id ? 'text-[var(--accent)]' : 'text-[var(--color-ink-3)]'} />
              {t.label}
            </button>
          ))}
        </nav>

        {/* content */}
        <div className="flex-1 min-w-0 border-l border-[var(--color-line)] pl-5">
          {tab === 'profile' && <ProfileTab p={p} toast={toast} />}
          {tab === 'stats' && <StatsTab stats={stats} chats={threads.length} messages={messages} />}
          {tab === 'billing' && <BillingTab stats={stats} prices={prices} onSave={savePrices} />}
          {tab === 'models' && <ModelsTab stats={stats} />}
          {tab === 'api' && <ApiTab logs={logs} />}
          {tab === 'appearance' && <AppearanceTab p={p} />}
          {tab === 'account' && <AccountTab p={p} toast={toast} />}
        </div>
      </div>
    </Modal>
  );
}

/* ---------------- tabs ---------------- */

function ProfileTab({ p, toast }: { p: any; toast: (t: string, k?: any) => void }) {
  const [genPrompt, setGenPrompt] = useState('');
  const [genBusy, setGenBusy] = useState(false);
  const onAvatar = (file?: File) => {
    if (!file) return;
    if (file.size > 700_000) {
      toast('Файл слишком большой — до 700 КБ', 'error');
      return;
    }
    const r = new FileReader();
    r.onload = () => {
      p.setAvatar(String(r.result));
      toast('Аватар обновлён', 'ok');
    };
    r.readAsDataURL(file);
  };
  const generate = async () => {
    setGenBusy(true);
    try {
      const r = await apiSend<{ image?: string; error?: string }>('/api/avatar/generate', 'POST', { prompt: genPrompt.trim() });
      if (r.image) {
        p.setAvatar(r.image);
        setGenPrompt('');
        toast('Аватар сгенерирован ИИ', 'ok');
      } else {
        toast(r.error || 'Не удалось сгенерировать аватар', 'error');
      }
    } catch (e: any) {
      toast(e.message || 'Не удалось сгенерировать аватар', 'error');
    } finally {
      setGenBusy(false);
    }
  };
  return (
    <div className="space-y-6">
      <div>
        <h3 className="text-[16px] font-bold">Профиль</h3>
        <p className="text-[13px] text-[var(--color-ink-2)] mt-0.5">Ваши личные данные — хранятся только на этом устройстве.</p>
      </div>
      <div className="flex items-center gap-5">
        <label className="relative group cursor-pointer flex-none">
          <AvatarBig src={p.avatar} name={p.name} />
          <span className="absolute inset-0 rounded-full bg-black/60 opacity-0 group-hover:opacity-100 transition-opacity grid place-items-center text-white">
            <Camera size={22} />
          </span>
          <input type="file" accept="image/*" className="hidden" onChange={(e) => onAvatar(e.target.files?.[0])} />
        </label>
        <div className="flex-1 min-w-0 space-y-2">
          <div className="flex items-center gap-2 flex-wrap">
            <button className="nx-btn" onClick={() => (document.querySelector('input[type=file]') as HTMLInputElement)?.click()}>
              Загрузить аватар
            </button>
            {p.avatar && (
              <button className="nx-btn nx-btn-ghost text-[var(--color-err)]" onClick={() => p.setAvatar(null)}>
                <Trash2 size={14} /> Убрать
              </button>
            )}
          </div>
          <div className="flex items-center gap-2">
            <input
              className="nx-input"
              placeholder="Опишите аватар для ИИ (необязательно)"
              value={genPrompt}
              maxLength={120}
              onChange={(e) => setGenPrompt(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && !genBusy && generate()}
            />
            <button className="nx-btn nx-btn-primary flex-none" onClick={generate} disabled={genBusy}>
              <Sparkles size={14} /> {genBusy ? 'Генерируется…' : 'Сгенерировать ИИ'}
            </button>
          </div>
          <p className="text-[11.5px] text-[var(--color-ink-3)]">
            Сгенерируйте аватар по описанию или выберите встроенный (AI-генерация) ниже.
          </p>
        </div>
      </div>
      <div>
        <div className="text-[13px] font-medium mb-2.5">Встроенные AI-аватарки</div>
        <div className="flex gap-3 flex-wrap">
          {AVATAR_PRESETS.map((preset) => {
            const active = p.avatar === preset.src;
            return (
              <button
                key={preset.id}
                title={preset.label}
                onClick={() => p.setAvatar(preset.src)}
                className="relative w-14 h-14 rounded-full overflow-hidden transition-transform hover:scale-105 flex-none"
                style={{
                  boxShadow: active ? `0 0 0 3px var(--accent), 0 10px 24px -10px rgba(0,0,0,0.7)` : '0 6px 16px -8px rgba(0,0,0,0.7)',
                  border: '2px solid ' + (active ? 'var(--accent)' : 'transparent'),
                }}
              >
                <img src={preset.src} alt={preset.label} className="w-full h-full object-cover" draggable={false} />
              </button>
            );
          })}
        </div>
      </div>
      <div className="grid grid-cols-2 gap-4">
        <Field label="Имя">
          <input className="nx-input" value={p.name} onChange={(e) => p.setName(e.target.value)} maxLength={40} />
        </Field>
        <Field label="Никнейм">
          <input className="nx-input" value={p.nickname} onChange={(e) => p.setNickname(e.target.value)} maxLength={32} />
        </Field>
      </div>
      <div className="text-[12.5px] text-[var(--color-ink-3)]">
        Имя отображается в приветствии на главной странице.
      </div>
    </div>
  );
}

function StatsTab({ stats, chats, messages }: { stats: Stats | null; chats: number; messages: number }) {
  const cards = [
    { label: 'Чатов', value: chats },
    { label: 'Сообщений', value: messages },
    { label: 'Запросов к API', value: stats?.requests ?? '…' },
    { label: 'Ошибок', value: stats?.errors ?? '…' },
    { label: 'Токенов вход', value: fmt(stats?.tokensIn) },
    { label: 'Токенов выход', value: fmt(stats?.tokensOut) },
  ];
  return (
    <div className="space-y-5">
      <div>
        <h3 className="text-[16px] font-bold">Статистика использования</h3>
        <p className="text-[13px] text-[var(--color-ink-2)] mt-0.5">Реальные счётчики запросов сервера Nexora.</p>
      </div>
      <div className="grid grid-cols-3 gap-3">
        {cards.map((c) => (
          <div key={c.label} className="nx-card p-4">
            <div className="text-[22px] font-extrabold tracking-tight">{c.value}</div>
            <div className="text-[12px] text-[var(--color-ink-2)] mt-1">{c.label}</div>
          </div>
        ))}
      </div>
    </div>
  );
}

function BillingTab({
  stats,
  prices,
  onSave,
}: {
  stats: Stats | null;
  prices: { in: string; out: string };
  onSave: (p: { in: string; out: string }) => void;
}) {
  const [local, setLocal] = useState(prices);
  useEffect(() => setLocal(prices), [prices]);
  const pin = Number(local.in) || 0;
  const pout = Number(local.out) || 0;
  const cost = ((stats?.tokensIn || 0) / 1e6) * pin + ((stats?.tokensOut || 0) / 1e6) * pout;
  return (
    <div className="space-y-5">
      <div>
        <h3 className="text-[16px] font-bold">Расходы</h3>
        <p className="text-[13px] text-[var(--color-ink-2)] mt-0.5">
          Nexora не хранит тарифы провайдеров. Укажите свои цены за 1 млн токенов — расчёт пойдёт по реальным счётчикам.
        </p>
      </div>
      <div className="grid grid-cols-2 gap-4">
        <Field label="Цена входящих, за 1M токенов">
          <input
            className="nx-input"
            inputMode="decimal"
            placeholder="0.00"
            value={local.in}
            onChange={(e) => setLocal({ ...local, in: e.target.value })}
          />
        </Field>
        <Field label="Цена исходящих, за 1M токенов">
          <input
            className="nx-input"
            inputMode="decimal"
            placeholder="0.00"
            value={local.out}
            onChange={(e) => setLocal({ ...local, out: e.target.value })}
          />
        </Field>
      </div>
      <button className="nx-btn nx-btn-primary" onClick={() => onSave(local)}>
        <Save size={15} /> Сохранить цены
      </button>
      <div className="nx-card p-5 flex items-center justify-between">
        <div>
          <div className="text-[13px] text-[var(--color-ink-2)]">Оценка расходов за всё время</div>
          <div className="text-[11.5px] text-[var(--color-ink-3)] mt-1">
            {(stats?.tokensIn || 0).toLocaleString('ru')} вход + {(stats?.tokensOut || 0).toLocaleString('ru')} выход токенов
          </div>
        </div>
        <div className="text-[26px] font-extrabold" style={{ color: 'var(--accent)' }}>
          {cost.toFixed(4)}
        </div>
      </div>
    </div>
  );
}

function ModelsTab({ stats }: { stats: Stats | null }) {
  const rows = stats?.byModel || [];
  const max = Math.max(1, ...rows.map((r) => r.count));
  return (
    <div className="space-y-5">
      <div>
        <h3 className="text-[16px] font-bold">Использование моделей</h3>
        <p className="text-[13px] text-[var(--color-ink-2)] mt-0.5">Распределение запросов по моделям.</p>
      </div>
      {rows.length === 0 && (
        <div className="nx-card p-6 text-[13.5px] text-[var(--color-ink-3)] text-center">
          Пока нет запросов — данные появятся после первого обращения к модели.
        </div>
      )}
      <div className="space-y-3">
        {rows.map((r) => (
          <div key={r.model}>
            <div className="flex justify-between text-[13px] mb-1.5">
              <span className="font-medium">{r.model}</span>
              <span className="text-[var(--color-ink-2)]">
                {r.count} · {fmt(r.tokensIn + r.tokensOut)} ток.
              </span>
            </div>
            <div className="h-2 rounded-full bg-[rgba(255,255,255,0.06)] overflow-hidden">
              <div
                className="h-full rounded-full"
                style={{
                  width: `${(r.count / max) * 100}%`,
                  background: 'linear-gradient(90deg, var(--accent-2), var(--accent))',
                }}
              />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

function ApiTab({ logs }: { logs: LogRow[] }) {
  return (
    <div className="space-y-4">
      <div>
        <h3 className="text-[16px] font-bold">История API</h3>
        <p className="text-[13px] text-[var(--color-ink-2)] mt-0.5">Последние запросы, проксированные сервером Nexora.</p>
      </div>
      <div className="border border-[var(--color-line)] rounded-xl overflow-hidden">
        <div className="grid grid-cols-[80px_1fr_90px_70px] gap-2 px-3 py-2.5 text-[11px] uppercase tracking-wider text-[var(--color-ink-3)] bg-[rgba(255,255,255,0.03)]">
          <span>Время</span>
          <span>Модель / действие</span>
          <span>Статус</span>
          <span className="text-right">Мс</span>
        </div>
        <div className="max-h-[300px] overflow-y-auto">
          {logs.length === 0 && <div className="p-6 text-center text-[13px] text-[var(--color-ink-3)]">Записей пока нет</div>}
          {logs.map((l) => (
            <div
              key={l.id}
              className="grid grid-cols-[80px_1fr_90px_70px] gap-2 px-3 py-2.5 text-[12.5px] border-t border-[var(--color-line)] items-center"
            >
              <span className="text-[var(--color-ink-3)]">{new Date(l.ts).toLocaleTimeString('ru', { hour: '2-digit', minute: '2-digit' })}</span>
              <span className="truncate">
                {l.model || l.action}
                {l.provider ? <span className="text-[var(--color-ink-3)]"> · {l.provider}</span> : null}
              </span>
              <span style={{ color: l.status === 'ok' ? 'var(--color-ok)' : 'var(--color-err)' }}>
                {l.status === 'ok' ? 'ok' : 'ошибка'}
              </span>
              <span className="text-right text-[var(--color-ink-2)]">{l.latencyMs ?? '—'}</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

function AppearanceTab({ p }: { p: any }) {
  return (
    <div className="space-y-6">
      <div>
        <h3 className="text-[16px] font-bold">Внешний вид</h3>
        <p className="text-[13px] text-[var(--color-ink-2)] mt-0.5">Акцентный цвет и плотность интерфейса.</p>
      </div>
      <div>
        <div className="text-[13px] font-medium mb-3">Акцентный цвет</div>
        <div className="flex gap-3 flex-wrap">
          {ACCENTS.map(([a, a2, label]) => {
            const active = p.accent === a;
            return (
              <button
                key={a}
                onClick={() => p.setAccent(a, a2)}
                title={label}
                className={`w-11 h-11 rounded-xl border-2 transition-transform ${active ? 'scale-110' : 'hover:scale-105'}`}
                style={{
                  background: `linear-gradient(135deg, ${a}, ${a2})`,
                  borderColor: active ? '#fff' : 'transparent',
                  boxShadow: active ? `0 0 0 3px rgba(255,255,255,0.15), 0 8px 20px -8px ${a}` : 'none',
                }}
              />
            );
          })}
        </div>
      </div>
      <div className="flex items-center justify-between nx-card p-4">
        <div>
          <div className="text-[13.5px] font-medium">Компактный режим</div>
          <div className="text-[12px] text-[var(--color-ink-3)]">Уменьшает отступы и высоту элементов</div>
        </div>
        <button className={`nx-switch ${p.compact ? 'on' : ''}`} onClick={() => p.setCompact(!p.compact)} aria-label="Компактный режим" />
      </div>
      <div>
        <div className="text-[13px] font-medium mb-2.5">Фон личного кабинета</div>
        <div className="grid grid-cols-2 gap-2.5">
          {BG_PRESETS.map((preset) => {
            const active = p.bg === preset.src;
            return (
              <button
                key={preset.id}
                title={preset.label}
                onClick={() => p.setBg(active ? null : preset.src)}
                className="relative h-[74px] rounded-xl overflow-hidden transition-transform hover:scale-[1.02]"
                style={{
                  boxShadow: active ? `0 0 0 2px var(--accent), 0 10px 22px -12px rgba(0,0,0,0.8)` : '0 0 0 1px var(--color-line)',
                  border: '1px solid ' + (active ? 'var(--accent)' : 'var(--color-line)'),
                }}
              >
                <img src={preset.src} alt={preset.label} className="absolute inset-0 w-full h-full object-cover" draggable={false} />
                <span className="absolute inset-x-0 bottom-0 text-[10.5px] font-semibold text-white/90 text-left px-2 py-1" style={{ background: 'linear-gradient(180deg, transparent, rgba(0,0,0,0.75))' }}>
                  {preset.label}
                </span>
              </button>
            );
          })}
        </div>
        <button
          className="nx-btn nx-btn-ghost mt-3"
          onClick={() => p.setBg(null)}
          disabled={!p.bg}
        >
          <Trash2 size={13} /> Сбросить фон
        </button>
      </div>
      <div className="text-[12.5px] text-[var(--color-ink-3)]">
        Тема интерфейса — единая тёмная (Deep Black) в стиле Nexora AI.
      </div>
    </div>
  );
}

function AccountTab({ p, toast }: { p: any; toast: (t: string, k?: any) => void }) {
  return (
    <div className="space-y-6">
      <div>
        <h3 className="text-[16px] font-bold">Настройки аккаунта</h3>
        <p className="text-[13px] text-[var(--color-ink-2)] mt-0.5">
          Профиль локальный: без облака и сторонних аккаунтов. Данные не покидают устройство.
        </p>
      </div>
      <div className="grid grid-cols-2 gap-4">
        <Field label="Имя">
          <input className="nx-input" value={p.name} onChange={(e) => p.setName(e.target.value)} />
        </Field>
        <Field label="Никнейм">
          <input className="nx-input" value={p.nickname} onChange={(e) => p.setNickname(e.target.value)} />
        </Field>
      </div>
      <div className="nx-card p-4 flex items-center justify-between">
        <div>
          <div className="text-[13.5px] font-medium">Сброс личных данных</div>
          <div className="text-[12px] text-[var(--color-ink-3)]">Имя, никнейм и аватар вернутся к значениям по умолчанию</div>
        </div>
        <button
          className="nx-btn"
          onClick={() => {
            p.setName('KILL No');
            p.setNickname('killno');
            p.setAvatar(null);
            p.setBg(null);
            toast('Личные данные сброшены', 'ok');
          }}
        >
          <Trash2 size={14} /> Сбросить
        </button>
      </div>
    </div>
  );
}

/* ---------------- helpers ---------------- */

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="block">
      <span className="block text-[12.5px] text-[var(--color-ink-2)] mb-1.5">{label}</span>
      {children}
    </label>
  );
}

function AvatarBig({ src, name }: { src: string | null; name: string }) {
  if (src) return <img src={src} alt="" className="w-24 h-24 rounded-full object-cover border-2 border-[var(--color-line-strong)] shadow-lg" />;
  return (
    <div
      className="w-24 h-24 rounded-full nx-avatar-init text-[34px] font-extrabold text-white border-2 border-[var(--color-line-strong)] shadow-lg"
      style={{ background: 'linear-gradient(135deg, #ff9a2e 0%, #7c3aed 130%)', textShadow: '0 1px 2px rgba(0,0,0,0.5)' }}
    >
      {(name || 'N').trim()[0]?.toUpperCase() || 'N'}
    </div>
  );
}

function fmt(n?: number) {
  if (n === undefined) return '…';
  if (n >= 1_000_000) return (n / 1_000_000).toFixed(2) + 'M';
  if (n >= 1_000) return (n / 1_000).toFixed(1) + 'K';
  return String(n);
}
