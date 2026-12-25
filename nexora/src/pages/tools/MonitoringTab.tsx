import { useCallback, useEffect, useState } from 'react';
import { Activity, RefreshCw, AlertCircle, CheckCircle2, Cpu, Zap } from 'lucide-react';
import { apiGet } from '../../lib/api';
import { ProviderIcon } from '../../components/icons/ProviderIcons';
import { timeAgo } from '../../components/layout/TopBarActions';
import type { LogRow } from '../../lib/types';

interface Stats {
  requests: number;
  errors: number;
  tokensIn: number;
  tokensOut: number;
  byModel: { model: string; count: number; tokensIn: number; tokensOut: number }[];
  byProvider: { provider: string; count: number }[];
}

interface Health {
  ok: boolean;
  version: string;
  uptime: number;
  keys: number;
  providersConnected: number;
  live: boolean;
}

export default function MonitoringTab() {
  const [stats, setStats] = useState<Stats | null>(null);
  const [logs, setLogs] = useState<LogRow[]>([]);
  const [health, setHealth] = useState<Health | null>(null);
  const [onlyErrors, setOnlyErrors] = useState(false);

  const load = useCallback(() => {
    apiGet<Stats>('/api/stats').then(setStats).catch(() => undefined);
    apiGet<{ rows: LogRow[] }>('/api/logs?limit=80').then((r) => setLogs(r.rows)).catch(() => undefined);
    apiGet<Health>('/api/health').then(setHealth).catch(() => setHealth(null));
  }, []);

  useEffect(() => {
    load();
    const t = setInterval(load, 15000);
    return () => clearInterval(t);
  }, [load]);

  const shown = onlyErrors ? logs.filter((l) => l.status === 'error') : logs;

  return (
    <div className="nx-fade-in max-w-[1100px]">
      <div className="flex items-center justify-between mb-4">
        <div>
          <h2 className="text-[19px] font-bold flex items-center gap-2.5">
            <Activity size={19} className="text-[var(--accent)]" /> Мониторинг
          </h2>
          <p className="text-[13px] text-[var(--color-ink-2)] mt-0.5">
            Статистика запросов, состояние подключений и ошибки — обновление каждые 15 секунд
          </p>
        </div>
        <button className="nx-btn" onClick={load}>
          <RefreshCw size={15} /> Обновить
        </button>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-5">
        <Card icon={<Zap size={17} />} color="#ff8a1e" value={stats?.requests ?? '…'} label="Всего запросов" />
        <Card icon={<AlertCircle size={17} />} color="#ef4444" value={stats?.errors ?? '…'} label="Ошибок" />
        <Card icon={<Cpu size={17} />} color="#22c55e" value={fmt(stats?.tokensIn)} label="Токенов вход" />
        <Card icon={<Cpu size={17} />} color="#3b82f6" value={fmt(stats?.tokensOut)} label="Токенов выход" />
      </div>

      <div className="grid lg:grid-cols-[1fr_320px] gap-4 mb-5">
        <div className="nx-card p-5">
          <div className="text-[14px] font-bold mb-3.5">Использование по моделям</div>
          {!stats?.byModel.length && (
            <div className="text-[13px] text-[var(--color-ink-3)] py-4">Запросов пока нет.</div>
          )}
          <div className="space-y-3">
            {stats?.byModel.slice(0, 8).map((m) => {
              const max = Math.max(...(stats?.byModel || [{ count: 1 }]).map((x) => x.count), 1);
              return (
                <div key={m.model}>
                  <div className="flex justify-between text-[13px] mb-1">
                    <span className="font-mono">{m.model}</span>
                    <span className="text-[var(--color-ink-2)]">{m.count} · {fmt(m.tokensIn + m.tokensOut)} ток.</span>
                  </div>
                  <div className="h-1.5 rounded-full bg-[rgba(255,255,255,0.06)] overflow-hidden">
                    <div
                      className="h-full rounded-full"
                      style={{ width: `${(m.count / max) * 100}%`, background: 'linear-gradient(90deg, var(--accent-2), var(--accent))' }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        <div className="nx-card p-5 space-y-3.5">
          <div className="text-[14px] font-bold">Состояние системы</div>
          <Row label="Сервер" value={health?.ok ? 'онлайн' : 'недоступен'} ok={health?.ok} />
          <Row label="Версия" value={health?.version || '—'} />
          <Row label="Аптайм" value={health ? `${Math.floor(health.uptime / 60)} мин` : '—'} />
          <Row label="API-ключи" value={health ? String(health.keys) : '—'} />
          <Row label="Провайдеры" value={health ? String(health.providersConnected) : '—'} />
          <Row label="Live Server" value={health?.live ? 'работает' : 'остановлен'} ok={health?.live} />
        </div>
      </div>

      <div className="nx-card overflow-hidden">
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-[var(--color-line)]">
          <span className="text-[14px] font-bold">Журнал событий</span>
          <button className={`nx-chip h-8 ${onlyErrors ? 'active' : ''}`} onClick={() => setOnlyErrors((v) => !v)}>
            Только ошибки
          </button>
        </div>
        <div className="max-h-[340px] overflow-y-auto divide-y divide-[var(--color-line)]">
          {shown.length === 0 && (
            <div className="py-10 text-center text-[13.5px] text-[var(--color-ink-3)]">Записей нет</div>
          )}
          {shown.map((l) => (
            <div key={l.id} className="grid grid-cols-[90px_1fr_100px_80px_90px] gap-3 px-5 py-3 text-[13px] items-center">
              <span className="text-[var(--color-ink-3)]">
                {new Date(l.ts).toLocaleTimeString('ru', { hour: '2-digit', minute: '2-digit', second: '2-digit' })}
              </span>
              <span className="truncate flex items-center gap-2">
                {l.provider && <ProviderIcon id={l.provider} size={15} />}
                <span className="font-mono text-[12.5px] truncate">{l.model || l.action}</span>
                {l.error && <span className="text-[#fca5a5] truncate">— {l.error}</span>}
              </span>
              <span className="flex items-center gap-1.5" style={{ color: l.status === 'ok' ? 'var(--color-ok)' : 'var(--color-err)' }}>
                {l.status === 'ok' ? <CheckCircle2 size={13} /> : <AlertCircle size={13} />}
                {l.status === 'ok' ? 'ok' : 'ошибка'}
              </span>
              <span className="text-right text-[var(--color-ink-2)]">{l.latencyMs != null ? `${l.latencyMs} мс` : '—'}</span>
              <span className="text-right text-[var(--color-ink-3)]">{timeAgo(l.ts)}</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

function Card({ icon, color, value, label }: { icon: React.ReactNode; color: string; value: string | number; label: string }) {
  return (
    <div className="nx-card px-5 py-4 flex items-center gap-3.5">
      <span className="w-10 h-10 rounded-xl grid place-items-center flex-none" style={{ background: `${color}1f`, border: `1px solid ${color}44`, color }}>
        {icon}
      </span>
      <div>
        <div className="text-[21px] font-extrabold leading-none">{value}</div>
        <div className="text-[12.5px] text-[var(--color-ink-2)] mt-1">{label}</div>
      </div>
    </div>
  );
}

function Row({ label, value, ok }: { label: string; value: string; ok?: boolean }) {
  return (
    <div className="flex items-center justify-between text-[13px]">
      <span className="text-[var(--color-ink-2)]">{label}</span>
      <span className="font-medium" style={{ color: ok === undefined ? 'var(--color-ink)' : ok ? 'var(--color-ok)' : 'var(--color-err)' }}>
        {value}
      </span>
    </div>
  );
}

function fmt(n?: number) {
  if (n === undefined) return '…';
  if (n >= 1_000_000) return (n / 1_000_000).toFixed(2) + 'M';
  if (n >= 1_000) return (n / 1_000).toFixed(1) + 'K';
  return String(n);
}
