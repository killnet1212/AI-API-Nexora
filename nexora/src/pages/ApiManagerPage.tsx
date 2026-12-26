import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Search, Plus, RefreshCw, ShieldCheck, CheckCircle2, AlertTriangle, XCircle,
  Star, Plug, PlugZap, KeyRound, Trash2, ExternalLink, Database, Settings2,
  ChevronDown, Check, Eye, EyeOff, Pencil, ArrowUpDown, Coins, BadgeCheck, Sparkles,
} from 'lucide-react';
import { ProviderIcon } from '../components/icons/ProviderIcons';
import Modal from '../components/ui/Modal';
import { apiGet, apiSend } from '../lib/api';
import { invalidateModels } from '../components/chat/ModelPicker';
import { useUi } from '../lib/store';
import { usePop } from '../lib/popover';
import PopoverPanel from '../components/ui/PopoverPanel';
import type { KeyMasked } from '../lib/types';
import { PROVIDER_PRICES } from '../lib/providerPrices';

interface ProviderView {
  id: string;
  name: string;
  site: string;
  docs: string;
  baseUrl: string;
  apiStyle: string;
  keyEnvHint: string;
  models: string[];
  modelsSource?: string;
  popular?: boolean;
  keyless?: boolean;
  custom?: boolean;
  favorite: boolean;
  connected: boolean;
  keys: number;
  status: 'ok' | 'error' | 'unknown' | 'none';
  error?: string;
}

type Tab = 'providers' | 'keys' | 'pricing';
type Filter = 'all' | 'on' | 'off' | 'fav';
type Sort = 'popular' | 'alpha' | 'connected';

export default function ApiManagerPage() {
  const toast = useUi((s) => s.toast);
  const [tab, setTab] = useState<Tab>('providers');
  const [providers, setProviders] = useState<ProviderView[]>([]);
  const [keys, setKeys] = useState<KeyMasked[]>([]);
  const [loading, setLoading] = useState(true);
  const [q, setQ] = useState('');
  const [filter, setFilter] = useState<Filter>('all');
  const [sort, setSort] = useState<Sort>('popular');
  const [selected, setSelected] = useState<string | null>(null);
  const [checking, setChecking] = useState(false);
  const [keyModal, setKeyModal] = useState(false);
  const [providerModal, setProviderModal] = useState(false);
  const [detail, setDetail] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const [p, k] = await Promise.all([
        apiGet<{ providers: ProviderView[] }>('/api/providers'),
        apiGet<{ keys: KeyMasked[] }>('/api/keys'),
      ]);
      setProviders(p.providers);
      setKeys(k.keys);
    } catch (e: any) {
      toast(`Не удалось загрузить данные: ${e.message}`, 'error');
    } finally {
      setLoading(false);
    }
  }, [toast]);

  useEffect(() => {
    load();
  }, [load]);

  const stats = useMemo(() => {
    const total = providers.length;
    const connected = providers.filter((p) => p.connected).length;
    const needs = keys.filter((k) => k.status === 'unknown').length;
    const errors = providers.filter((p) => p.status === 'error').length;
    return { total, connected, needs, errors };
  }, [providers, keys]);

  const shown = useMemo(() => {
    let list = [...providers];
    const query = q.trim().toLowerCase();
    if (query)
      list = list.filter(
        (p) =>
          p.name.toLowerCase().includes(query) ||
          p.models.some((m) => m.toLowerCase().includes(query)),
      );
    if (filter === 'on') list = list.filter((p) => p.connected);
    if (filter === 'off') list = list.filter((p) => !p.connected);
    if (filter === 'fav') list = list.filter((p) => p.favorite);
    if (sort === 'popular') list.sort((a, b) => Number(!!b.popular) - Number(!!a.popular) || a.name.localeCompare(b.name));
    if (sort === 'alpha') list.sort((a, b) => a.name.localeCompare(b.name));
    if (sort === 'connected') list.sort((a, b) => Number(b.connected) - Number(a.connected) || a.name.localeCompare(b.name));
    return list;
  }, [providers, q, filter, sort]);

  const toggleFav = async (p: ProviderView) => {
    setProviders((list) => list.map((x) => (x.id === p.id ? { ...x, favorite: !x.favorite } : x)));
    await apiSend(`/api/providers/${p.id}`, 'PATCH', { favorite: !p.favorite }).catch(() => load());
  };

  const checkAll = async () => {
    setChecking(true);
    try {
      const r = await apiSend<{ checked: number; okCount: number; failCount: number }>(
        '/api/providers/check-all',
        'POST',
      );
      invalidateModels();
      toast(
        r.failCount
          ? `Проверено ${r.checked}: ${r.okCount} ок, ${r.failCount} с ошибкой`
          : `Проверено ${r.checked} ключ(ей) — всё в порядке`,
        r.failCount ? 'error' : 'ok',
      );
      await load();
    } catch (e: any) {
      toast(e.message, 'error');
    } finally {
      setChecking(false);
    }
  };

  const refresh = async () => {
    invalidateModels();
    await load();
    toast('Список провайдеров обновлён', 'ok');
  };

  return (
    <>
      {/* header */}
      <header className="px-7 pt-6 flex-none">
        <div className="flex items-start justify-between gap-4">
          <div>
            <h1 className="text-[30px] font-extrabold tracking-tight leading-none">
              API <span style={{ color: 'var(--accent)' }}>Manager</span>
            </h1>
            <p className="text-[13.5px] text-[var(--color-ink-2)] mt-1.5">Провайдеры и ключи в одном месте</p>
          </div>
          <div className="flex items-center gap-2.5 pt-1">
            <button className="nx-btn" onClick={checkAll} disabled={checking || !keys.length}>
              {checking ? <RefreshCw size={15} className="animate-spin" /> : <ShieldCheck size={15} />}
              {checking ? 'Проверяем...' : 'Проверить все'}
            </button>
            <button className="nx-btn" onClick={refresh}>
              <RefreshCw size={15} /> Обновить
            </button>
            <button className="nx-btn nx-btn-primary" onClick={() => setProviderModal(true)}>
              <Plus size={15} /> Добавить провайдера
            </button>
          </div>
        </div>

        {/* tabs */}
        <div className="flex items-center gap-2 mt-5">
          {(
            [
              ['providers', 'Провайдеры'],
              ['keys', `Ключи${keys.length ? ` (${keys.length})` : ''}`],
              ['pricing', 'Тарифы'],
            ] as [Tab, string][]
          ).map(([id, label]) => (
            <button
              key={id}
              onClick={() => setTab(id)}
              className={`h-9 px-4 rounded-lg text-[13.5px] font-semibold transition-colors ${
                tab === id
                  ? 'bg-[rgba(255,138,30,0.14)] text-white border border-[rgba(255,138,30,0.4)]'
                  : 'text-[var(--color-ink-2)] border border-transparent hover:bg-[rgba(255,255,255,0.05)]'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </header>

      <div className="flex-1 overflow-y-auto px-7 pb-8 pt-5">
        {tab === 'providers' ? (
          <>
            {/* section title */}
            <div className="flex items-end justify-between mb-4">
              <div>
                <h2 className="text-[19px] font-bold">AI Провайдеры</h2>
                <p className="text-[13px] text-[var(--color-ink-2)] mt-0.5">Ключи, адреса и проверка подключения</p>
              </div>
            </div>

            {/* stats */}
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-5">
              <Stat icon={<Database size={18} />} color="#ff8a1e" value={stats.total} label="Всего провайдеров" />
              <Stat icon={<CheckCircle2 size={18} />} color="#22c55e" value={stats.connected} label="Подключено" />
              <Stat icon={<Settings2 size={18} />} color="#f59e0b" value={stats.needs} label="Требуют настройки" />
              <Stat icon={<XCircle size={18} />} color="#ef4444" value={stats.errors} label="Ошибки подключения" />
            </div>

            {/* filters */}
            <div className="flex flex-wrap items-center gap-3 mb-5">
              <div className="relative flex-1 min-w-[240px] max-w-[360px]">
                <Search size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[var(--color-ink-3)]" />
                <input
                  className="nx-input pl-10"
                  placeholder="Поиск среди провайдеров..."
                  value={q}
                  onChange={(e) => setQ(e.target.value)}
                />
              </div>
              <div className="flex items-center gap-2">
                {(
                  [
                    ['all', 'Все'],
                    ['on', 'Подключенные'],
                    ['off', 'Не подключенные'],
                    ['fav', 'Избранные'],
                  ] as [Filter, string][]
                ).map(([id, label]) => (
                  <button key={id} className={`nx-chip ${filter === id ? 'active' : ''}`} onClick={() => setFilter(id)}>
                    {label}
                  </button>
                ))}
              </div>
              <div className="ml-auto relative">
                <SortMenu value={sort} onChange={setSort} />
              </div>
            </div>

            {/* grid */}
            {loading ? (
              <div className="grid md:grid-cols-2 xl:grid-cols-3 gap-4">
                {Array.from({ length: 9 }).map((_, i) => (
                  <div key={i} className="nx-card h-[148px] nx-shimmer" />
                ))}
              </div>
            ) : shown.length === 0 ? (
              <div className="nx-card p-10 text-center text-[14px] text-[var(--color-ink-3)]">
                Ничего не найдено. Измените запрос или фильтр.
              </div>
            ) : (
              <div className="grid md:grid-cols-2 xl:grid-cols-3 gap-4">
                {shown.map((p, i) => (
                  <div
                    key={p.id}
                    className={`nx-card nx-card-hover nx-sheen p-4 flex flex-col cursor-pointer ${
                      selected === p.id ? 'ring-1' : ''
                    }`}
                    style={
                      selected === p.id
                        ? {
                            borderColor: 'rgba(255,138,30,0.65)',
                            boxShadow: '0 0 0 1px rgba(255,138,30,0.45), 0 16px 40px -22px rgba(255,122,26,0.5)',
                          }
                        : p.status === 'error'
                          ? { borderColor: 'rgba(239,68,68,0.35)' }
                          : undefined
                    }
                    onClick={() => setSelected(p.id === selected ? null : p.id)}
                  >
                    <div className="flex items-start gap-3">
                      <span
                        className="w-11 h-11 rounded-xl grid place-items-center flex-none"
                        style={{ background: 'rgba(255,255,255,0.05)', border: '1px solid var(--color-line)' }}
                      >
                        <ProviderIcon id={p.id} size={26} />
                      </span>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2">
                          <span className="font-bold text-[15px] truncate">{p.name}</span>
                          {p.custom && (
                            <span className="nx-badge bg-[rgba(255,255,255,0.07)] text-[var(--color-ink-2)]">свой</span>
                          )}
                        </div>
                        <div className="text-[12px] text-[var(--color-ink-2)] mt-1 leading-snug line-clamp-2 min-h-[32px]">
                          {p.models.length ? (
                            <>
                              {p.models.slice(0, 3).join(', ')}
                              {p.models.length > 3 ? ` и др.` : ''}
                            </>
                          ) : (
                            <span className="italic text-[var(--color-ink-3)]">Модели не запрошены — подключите ключ</span>
                          )}
                        </div>
                      </div>
                      <button
                        className="w-8 h-8 rounded-lg grid place-items-center flex-none transition-colors"
                        style={{ color: p.favorite ? '#fbbf24' : 'var(--color-ink-3)' }}
                        onClick={(e) => {
                          e.stopPropagation();
                          toggleFav(p);
                        }}
                        title="В избранное"
                      >
                        <Star size={16} fill={p.favorite ? '#fbbf24' : 'none'} />
                      </button>
                    </div>

                    <div className="flex items-center justify-between mt-4 pt-3 border-t border-[var(--color-line)]">
                      <span className="flex items-center gap-1.5 text-[12.5px]">
                        <span
                          className="w-1.5 h-1.5 rounded-full"
                          style={{
                            background:
                              p.status === 'ok' ? 'var(--color-ok)' : p.status === 'error' ? 'var(--color-err)' : '#71717a',
                          }}
                        />
                        <span className="text-[var(--color-ink-2)]">
                          {p.keyless
                            ? 'Бесплатно · без ключа'
                            : p.status === 'ok'
                            ? `Подключено${p.keys > 1 ? ` · ${p.keys} ключа` : ''}`
                            : p.status === 'error'
                              ? 'Ошибка подключения'
                              : p.status === 'unknown'
                                ? 'Требует настройки'
                                : 'Не подключен'}
                        </span>
                      </span>
                      <button
                        className={`h-8 px-3 rounded-lg text-[12.5px] font-semibold flex items-center gap-1.5 transition-all ${
                          p.connected
                            ? 'border border-[var(--color-line-strong)] bg-[rgba(255,255,255,0.05)] hover:bg-[rgba(255,255,255,0.09)]'
                            : 'text-white hover:brightness-110'
                        }`}
                        style={
                          p.connected
                            ? undefined
                            : {
                                background: 'linear-gradient(135deg, #ff9a2e, #ff7a00)',
                                boxShadow: '0 8px 20px -10px rgba(255,122,26,0.8)',
                              }
                        }
                    onClick={(e) => {
                      e.stopPropagation();
                      setDetail(p.id);
                    }}
                      >
                        {p.connected ? <KeyRound size={13} /> : <Plug size={13} />}
                        {p.keyless ? 'Модели' : p.connected ? 'Управление' : 'Подключить'}
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </>
        ) : tab === 'pricing' ? (
          <PricingTab providers={providers} />
        ) : (
          <KeysTab
            keys={keys}
            providers={providers}
            onAdd={() => setKeyModal(true)}
            onChanged={async () => {
              invalidateModels();
              await load();
            }}
          />
        )}
      </div>

      <AddKeyModal
        open={keyModal}
        providers={providers}
        preset={selected}
        onClose={() => setKeyModal(false)}
        onSaved={async () => {
          setKeyModal(false);
          invalidateModels();
          await load();
        }}
      />
      <AddProviderModal
        open={providerModal}
        onClose={() => setProviderModal(false)}
        onSaved={async () => {
          setProviderModal(false);
          await load();
        }}
      />
      <ProviderDetail
        providerId={detail}
        providers={providers}
        keys={keys}
        onClose={() => setDetail(null)}
        onChanged={async () => {
          invalidateModels();
          await load();
        }}
      />
      {/* provider detail modal */}
    </>
  );
}

/* ================= stats card ================= */
function Stat({ icon, color, value, label }: { icon: React.ReactNode; color: string; value: number; label: string }) {
  return (
    <div className="nx-card px-5 py-4 flex items-center gap-3.5">
      <span
        className="w-10 h-10 rounded-xl grid place-items-center flex-none"
        style={{ background: `${color}1f`, border: `1px solid ${color}44`, color }}
      >
        {icon}
      </span>
      <div>
        <div className="text-[22px] font-extrabold leading-none">{value}</div>
        <div className="text-[12.5px] text-[var(--color-ink-2)] mt-1">{label}</div>
      </div>
    </div>
  );
}

/* ================= sort menu ================= */
function SortMenu({ value, onChange }: { value: Sort; onChange: (s: Sort) => void }) {
  const pop = usePop('sort');
  const labels: Record<Sort, string> = {
    popular: 'Сначала популярные',
    alpha: 'По алфавиту',
    connected: 'Подключенные первыми',
  };
  return (
    <div className="relative">
      <button
        className="nx-chip gap-2"
        data-pop="sort"
        aria-expanded={pop.isOpen}
        onClick={(e) => pop.toggle(e.currentTarget)}
      >
        <ArrowUpDown size={14} /> {labels[value]} <ChevronDown size={14} />
      </button>
      {pop.isOpen && (
        <PopoverPanel
          id="sort"
          closing={pop.closing}
          onClose={pop.close}
          align="right"
          side="bottom"
          width={224}
          className="p-1"
        >
          {(Object.keys(labels) as Sort[]).map((s) => (
            <button
              key={s}
              className="w-full text-left px-3 h-9 rounded-lg text-[13px] flex items-center justify-between hover:bg-[rgba(255,255,255,0.06)]"
              onClick={() => {
                onChange(s);
                pop.close();
              }}
            >
              {labels[s]} {value === s && <Check size={14} className="text-[var(--accent)]" />}
            </button>
          ))}
        </PopoverPanel>
      )}
    </div>
  );
}

/* ================= keys tab ================= */
function KeysTab({
  keys,
  providers,
  onAdd,
  onChanged,
}: {
  keys: KeyMasked[];
  providers: ProviderView[];
  onAdd: () => void;
  onChanged: () => void;
}) {
  const toast = useUi((s) => s.toast);
  const [checkingId, setCheckingId] = useState<string | null>(null);

  const check = async (id: string) => {
    setCheckingId(id);
    try {
      const r = await apiSend<{ ok: boolean; error?: string }>(`/api/keys/${id}/check`, 'POST');
      toast(r.ok ? 'Подключение подтверждено' : `Ошибка: ${r.error}`, r.ok ? 'ok' : 'error');
      onChanged();
    } catch (e: any) {
      toast(e.message, 'error');
    } finally {
      setCheckingId(null);
    }
  };

  const makeDefault = async (id: string) => {
    await apiSend(`/api/keys/${id}`, 'PATCH', { isDefault: true });
    toast('Ключ назначен основным', 'ok');
    onChanged();
  };

  const remove = async (id: string) => {
    await apiSend(`/api/keys/${id}`, 'DELETE');
    toast('Ключ удалён', 'ok');
    onChanged();
  };

  const nameOf = (pid: string) => providers.find((p) => p.id === pid)?.name || pid;

  return (
    <>
      <div className="flex items-end justify-between mb-4">
        <div>
          <h2 className="text-[19px] font-bold">API-ключи</h2>
          <p className="text-[13px] text-[var(--color-ink-2)] mt-0.5">
            Секреты хранятся только на сервере Nexora — никогда не попадают в localStorage или URL
          </p>
        </div>
        <button className="nx-btn nx-btn-primary" onClick={onAdd}>
          <Plus size={15} /> Добавить ключ
        </button>
      </div>

      {keys.length === 0 ? (
        <div className="nx-card p-12 text-center">
          <KeyRound size={36} className="mx-auto text-[var(--color-ink-3)] mb-3" />
          <div className="text-[15px] font-semibold">Ключей пока нет</div>
          <div className="text-[13.5px] text-[var(--color-ink-2)] mt-1.5 mb-5">
            Подключите первый провайдер, чтобы начать общение с моделями
          </div>
          <button className="nx-btn nx-btn-primary mx-auto" onClick={onAdd}>
            <Plus size={15} /> Добавить ключ
          </button>
        </div>
      ) : (
        <div className="nx-card overflow-hidden">
          <div className="grid grid-cols-[1.4fr_1.2fr_1fr_130px_150px] gap-3 px-5 py-3 text-[11px] uppercase tracking-wider text-[var(--color-ink-3)] bg-[rgba(255,255,255,0.03)] border-b border-[var(--color-line)]">
            <span>Провайдер</span>
            <span>Название ключа</span>
            <span>Секрет</span>
            <span>Статус</span>
            <span className="text-right">Действия</span>
          </div>
          <div className="divide-y divide-[var(--color-line)]">
            {keys.map((k) => (
              <div key={k.id} className="grid grid-cols-[1.4fr_1.2fr_1fr_130px_150px] gap-3 px-5 py-3.5 items-center text-[13.5px] hover:bg-[rgba(255,255,255,0.02)]">
                <span className="flex items-center gap-2.5 font-medium min-w-0">
                  <ProviderIcon id={k.providerId} size={20} />
                  <span className="truncate">{nameOf(k.providerId)}</span>
                  {k.isDefault && <span className="nx-badge" style={{ background: 'rgba(255,138,30,0.15)', color: 'var(--accent)' }}>основной</span>}
                </span>
                <span className="truncate text-[var(--color-ink-2)]">{k.name}</span>
                <span className="font-mono text-[12.5px] text-[var(--color-ink-2)]">{k.masked}</span>
                <span className="flex items-center gap-1.5 text-[12.5px]">
                  <span
                    className="w-1.5 h-1.5 rounded-full"
                    style={{ background: k.status === 'ok' ? 'var(--color-ok)' : k.status === 'error' ? 'var(--color-err)' : '#71717a' }}
                  />
                  {k.status === 'ok' ? 'активен' : k.status === 'error' ? 'ошибка' : 'не проверен'}
                </span>
                <span className="flex items-center justify-end gap-1">
                  <button
                    className="w-8 h-8 rounded-lg grid place-items-center hover:bg-[rgba(255,255,255,0.08)] text-[var(--color-ink-2)]"
                    title="Проверить"
                    onClick={() => check(k.id)}
                  >
                    {checkingId === k.id ? <RefreshCw size={14} className="animate-spin" /> : <PlugZap size={14} />}
                  </button>
                  <button
                    className="w-8 h-8 rounded-lg grid place-items-center hover:bg-[rgba(255,255,255,0.08)]"
                    style={{ color: k.isDefault ? '#fbbf24' : 'var(--color-ink-2)' }}
                    title="Сделать основным"
                    onClick={() => makeDefault(k.id)}
                  >
                    <Star size={14} fill={k.isDefault ? '#fbbf24' : 'none'} />
                  </button>
                  <button
                    className="w-8 h-8 rounded-lg grid place-items-center text-[var(--color-err)] hover:bg-[rgba(239,68,68,0.12)]"
                    title="Удалить"
                    onClick={() => remove(k.id)}
                  >
                    <Trash2 size={14} />
                  </button>
                </span>
              </div>
            ))}
          </div>
        </div>
      )}
      {keys.some((k) => k.status === 'error') && (
        <div className="mt-4 text-[12.5px] text-[#fca5a5]">
          Ошибка проверки: {keys.find((k) => k.status === 'error')?.error}
        </div>
      )}
    </>
  );
}

/* ================= add key modal ================= */
function AddKeyModal({
  open,
  providers,
  preset,
  onClose,
  onSaved,
}: {
  open: boolean;
  providers: ProviderView[];
  preset: string | null;
  onClose: () => void;
  onSaved: () => void;
}) {
  const toast = useUi((s) => s.toast);
  const [providerId, setProviderId] = useState('');
  const [name, setName] = useState('');
  const [secret, setSecret] = useState('');
  const [baseUrl, setBaseUrl] = useState('');
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<{ ok: boolean; msg: string } | null>(null);
  const [canForce, setCanForce] = useState(false);

  useEffect(() => {
    if (open) {
      const pid = preset || providers[0]?.id || '';
      setProviderId(pid);
      setName('');
      setSecret('');
      setBaseUrl(providers.find((p) => p.id === pid)?.baseUrl || '');
      setResult(null);
      setCanForce(false);
      setBusy(false);
    }
  }, [open, preset, providers]);

  const prov = providers.find((p) => p.id === providerId);

  const submit = async (force = false) => {
    if (!providerId || !secret) return toast('Выберите провайдер и введите секрет', 'error');
    setBusy(true);
    setCanForce(false);
    try {
      const r = await apiSend<{ key: KeyMasked; models: string[] }>('/api/keys', 'POST', {
        providerId,
        name: name || undefined,
        secret,
        baseUrl: baseUrl && baseUrl !== prov?.baseUrl ? baseUrl : undefined,
        force,
      });
      setResult({ ok: true, msg: `Подключение подтверждено · моделей получено: ${r.models.length}` });
      toast('Ключ сохранён и проверен', 'ok');
      setTimeout(() => {
        onSaved();
        onClose();
      }, 700);
    } catch (e: any) {
      setResult({ ok: false, msg: e.message });
      setCanForce(!!e.data?.canForce);
      if (!force) toast('Проверка не прошла' + (e.data?.canForce ? ' — можно сохранить без проверки' : ''), 'error');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal open={open} onClose={onClose} title="Подключение API-ключа" width={560}>
      <div className="space-y-4">
        <label className="block">
          <span className="block text-[12.5px] text-[var(--color-ink-2)] mb-1.5">Провайдер *</span>
          <div className="relative">
            <select
              className="nx-input appearance-none pr-10"
              value={providerId}
              onChange={(e) => {
                setProviderId(e.target.value);
                const p = providers.find((x) => x.id === e.target.value);
                setBaseUrl(p?.baseUrl || '');
              }}
            >
              {providers.map((p) => (
                <option key={p.id} value={p.id} style={{ background: '#141417' }}>
                  {p.name}
                </option>
              ))}
            </select>
            <span className="absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none">
              {providerId && <ProviderIcon id={providerId} size={18} />}
            </span>
          </div>
        </label>

        <label className="block">
          <span className="block text-[12.5px] text-[var(--color-ink-2)] mb-1.5">Название ключа</span>
          <input
            className="nx-input"
            placeholder="Например: рабочий ключ"
            value={name}
            onChange={(e) => setName(e.target.value)}
            maxLength={60}
          />
        </label>

        <label className="block">
          <span className="block text-[12.5px] text-[var(--color-ink-2)] mb-1.5">
            Секрет {prov?.keyEnvHint && <span className="text-[var(--color-ink-3)]">· формат {prov.keyEnvHint}</span>}
          </span>
          <div className="relative">
            <input
              className="nx-input pr-11 font-mono"
              type={show ? 'text' : 'password'}
              placeholder="Вставьте API-ключ"
              value={secret}
              onChange={(e) => setSecret(e.target.value)}
              autoComplete="off"
              spellCheck={false}
            />
            <button
              className="absolute right-2 top-1/2 -translate-y-1/2 w-8 h-8 grid place-items-center text-[var(--color-ink-3)] hover:text-white"
              onClick={() => setShow((v) => !v)}
              type="button"
            >
              {show ? <EyeOff size={16} /> : <Eye size={16} />}
            </button>
          </div>
        </label>

        <label className="block">
          <span className="block text-[12.5px] text-[var(--color-ink-2)] mb-1.5">
            Base URL <span className="text-[var(--color-ink-3)]">· можно изменить для прокси и Azure</span>
          </span>
          <input className="nx-input font-mono text-[13px]" value={baseUrl} onChange={(e) => setBaseUrl(e.target.value)} />
        </label>

        {result && (
          <div
            className="px-4 py-3 rounded-xl text-[13px] flex items-start gap-2.5"
            style={
              result.ok
                ? { background: 'rgba(34,197,94,0.1)', border: '1px solid rgba(34,197,94,0.35)', color: '#86efac' }
                : { background: 'rgba(239,68,68,0.09)', border: '1px solid rgba(239,68,68,0.35)', color: '#fca5a5' }
            }
          >
            {result.ok ? <CheckCircle2 size={16} className="flex-none mt-0.5" /> : <AlertTriangle size={16} className="flex-none mt-0.5" />}
            <span>{result.msg}</span>
          </div>
        )}

        <div className="text-[12px] text-[var(--color-ink-3)] flex items-start gap-2">
          <ShieldCheck size={14} className="flex-none mt-0.5 text-[var(--color-ok)]" />
          Секрет передаётся напрямую на сервер Nexora, проверяется реальным запросом к провайдеру и хранится в защищённом файле данных — не в браузере.
        </div>

        <div className="flex items-center justify-end gap-2.5 pt-1">
          <button className="nx-btn" onClick={onClose} disabled={busy}>
            Отмена
          </button>
          {canForce && !result?.ok && (
            <button className="nx-btn" onClick={() => submit(true)} disabled={busy}>
              Сохранить без проверки
            </button>
          )}
          <button className="nx-btn nx-btn-primary min-w-[210px]" onClick={() => submit(false)} disabled={busy}>
            {busy ? <RefreshCw size={15} className="animate-spin" /> : <PlugZap size={15} />}
            {busy ? 'Проверяем подключение...' : 'Проверить и сохранить'}
          </button>
        </div>
      </div>
    </Modal>
  );
}

/* ================= add provider modal ================= */
function AddProviderModal({
  open,
  onClose,
  onSaved,
}: {
  open: boolean;
  onClose: () => void;
  onSaved: () => void;
}) {
  const toast = useUi((s) => s.toast);
  const [name, setName] = useState('');
  const [baseUrl, setBaseUrl] = useState('');
  const [style, setStyle] = useState('openai');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (open) {
      setName('');
      setBaseUrl('');
      setStyle('openai');
    }
  }, [open]);

  const submit = async () => {
    if (!name.trim() || !baseUrl.trim()) return toast('Заполните название и baseUrl', 'error');
    setBusy(true);
    try {
      await apiSend('/api/providers', 'POST', { name, baseUrl, apiStyle: style });
      toast('Провайдер добавлен', 'ok');
      onSaved();
      onClose();
    } catch (e: any) {
      toast(e.message, 'error');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal open={open} onClose={onClose} title="Добавить провайдера" width={520}>
      <div className="space-y-4">
        <label className="block">
          <span className="block text-[12.5px] text-[var(--color-ink-2)] mb-1.5">Название *</span>
          <input className="nx-input" placeholder="Мой LLM-сервис" value={name} onChange={(e) => setName(e.target.value)} />
        </label>
        <label className="block">
          <span className="block text-[12.5px] text-[var(--color-ink-2)] mb-1.5">Base URL *</span>
          <input
            className="nx-input font-mono text-[13px]"
            placeholder="https://api.example.com/v1"
            value={baseUrl}
            onChange={(e) => setBaseUrl(e.target.value)}
          />
        </label>
        <label className="block">
          <span className="block text-[12.5px] text-[var(--color-ink-2)] mb-1.5">Совместимость API</span>
          <select className="nx-input" value={style} onChange={(e) => setStyle(e.target.value)}>
            <option value="openai" style={{ background: '#141417' }}>OpenAI-compatible (/chat/completions)</option>
            <option value="anthropic" style={{ background: '#141417' }}>Anthropic (/messages)</option>
            <option value="gemini" style={{ background: '#141417' }}>Google Gemini (:generateContent)</option>
          </select>
        </label>
        <div className="flex justify-end gap-2.5">
          <button className="nx-btn" onClick={onClose}>Отмена</button>
          <button className="nx-btn nx-btn-primary" onClick={submit} disabled={busy}>
            <Plus size={15} /> Добавить
          </button>
        </div>
      </div>
    </Modal>
  );
}

/* ================= provider detail ================= */
function ProviderDetail({
  providerId,
  providers,
  keys,
  onClose,
  onChanged,
}: {
  providerId: string | null;
  providers: ProviderView[];
  keys: KeyMasked[];
  onClose: () => void;
  onChanged: () => void;
}) {
  const toast = useUi((s) => s.toast);
  const [manualModel, setManualModel] = useState('');
  const p = providers.find((x) => x.id === providerId) || null;
  const pKeys = keys.filter((k) => k.providerId === providerId);

  const addModel = async () => {
    if (!manualModel.trim() || !providerId) return;
    await apiSend('/api/models/manual', 'POST', { providerId, model: manualModel.trim() });
    setManualModel('');
    toast('Модель добавлена в каталог', 'ok');
    onChanged();
  };

  const delModel = async (m: string) => {
    await apiSend('/api/models/manual', 'DELETE', { providerId, model: m });
    onChanged();
  };

  return (
    <Modal open={!!p} onClose={onClose} title={p ? (
      <span className="flex items-center gap-2.5">
        <ProviderIcon id={p.id} size={20} /> {p.name}
      </span>
    ) : ''} width={640}>
      {p && (
        <div className="space-y-5">
          <div className="flex flex-wrap items-center gap-3 text-[13px]">
            <span className="nx-chip" style={{ color: p.connected ? 'var(--color-ok)' : 'var(--color-ink-2)' }}>
              {p.connected ? `Подключено · ${p.keys} ключ(ей)` : 'Не подключен'}
            </span>
            <a className="nx-chip" href={p.docs || p.site} target="_blank" rel="noreferrer">
              Документация <ExternalLink size={13} />
            </a>
            <span className="nx-chip font-mono text-[12px] max-w-[280px] truncate" title={p.baseUrl}>
              {p.baseUrl}
            </span>
          </div>

          <div>
            <div className="text-[13px] font-semibold mb-2.5 flex items-center gap-2">
              <KeyRound size={14} className="text-[var(--accent)]" /> Ключи провайдера
            </div>
            {pKeys.length === 0 ? (
              <div className="text-[13px] text-[var(--color-ink-3)] py-2">Ключей нет — нажмите «Подключить» на карточке.</div>
            ) : (
              <div className="space-y-2">
                {pKeys.map((k) => (
                  <div key={k.id} className="flex items-center gap-3 px-3.5 py-2.5 rounded-xl border border-[var(--color-line)] bg-[rgba(255,255,255,0.03)] text-[13px]">
                    <span className="font-mono text-[12.5px] flex-1 truncate">{k.masked}</span>
                    <span className="text-[var(--color-ink-3)] truncate max-w-[140px]">{k.name}</span>
                    <span
                      className="w-1.5 h-1.5 rounded-full flex-none"
                      style={{ background: k.status === 'ok' ? 'var(--color-ok)' : k.status === 'error' ? 'var(--color-err)' : '#71717a' }}
                    />
                    <button
                      className="nx-btn h-7 px-2.5 text-[12px]"
                      onClick={async () => {
                        await apiSend(`/api/keys/${k.id}/check`, 'POST');
                        toast('Проверено', 'ok');
                        onChanged();
                      }}
                    >
                      Проверить
                    </button>
                    <button
                      className="w-7 h-7 rounded-md grid place-items-center text-[var(--color-err)] hover:bg-[rgba(239,68,68,0.12)]"
                      onClick={async () => {
                        await apiSend(`/api/keys/${k.id}`, 'DELETE');
                        toast('Ключ удалён', 'ok');
                        onChanged();
                      }}
                    >
                      <Trash2 size={13} />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div>
            <div className="text-[13px] font-semibold mb-2.5 flex items-center gap-2">
              <Database size={14} className="text-[var(--accent)]" /> Каталог моделей
              {p.modelsSource && (
                <span className="text-[11.5px] text-[var(--color-ink-3)] font-normal">· источник: {p.modelsSource}</span>
              )}
            </div>
            <div className="flex flex-wrap gap-2 max-h-[180px] overflow-y-auto">
              {p.models.length === 0 && (
                <span className="text-[13px] text-[var(--color-ink-3)]">
                  Пусто. Модели появятся после проверки ключа или добавления вручную.
                </span>
              )}
              {p.models.map((m) => (
                <span key={m} className="nx-chip font-mono text-[12px] group">
                  {m}
                  <button
                    className="opacity-0 group-hover:opacity-100 text-[var(--color-err)]"
                    onClick={() => delModel(m)}
                    title="Убрать из каталога"
                  >
                    ×
                  </button>
                </span>
              ))}
            </div>
            <div className="flex gap-2 mt-3">
              <input
                className="nx-input flex-1 h-9 text-[13px] font-mono"
                placeholder="model-id для ручного добавления"
                value={manualModel}
                onChange={(e) => setManualModel(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && addModel()}
              />
              <button className="nx-btn h-9" onClick={addModel}>
                <Plus size={14} /> Добавить
              </button>
            </div>
          </div>
        </div>
      )}
    </Modal>
  );
}

/* ================= pricing tab ================= */
function ProviderPriceRow({ provider }: { provider: ProviderView }) {
  const price = PROVIDER_PRICES[provider.id];
  if (!price) return null;
  const isFree = price.pricingModel === 'free' || price.pricingModel === 'local';
  return (
    <div className="nx-card p-4 flex flex-col gap-2.5" style={{ minHeight: 132 }}>
      <div className="flex items-center gap-2.5">
        <span
          className="w-10 h-10 rounded-xl grid place-items-center flex-none"
          style={{ background: 'rgba(255,255,255,0.05)', border: '1px solid var(--color-line)' }}
        >
          <ProviderIcon id={provider.id} size={20} />
        </span>
        <div className="min-w-0 flex-1">
          <div className="font-semibold text-[14px] leading-tight truncate">{provider.name}</div>
          <div className="text-[11.5px] text-[var(--color-ink-3)] mt-0.5 flex items-center gap-1.5">
            {isFree ? (
              <span className="text-[#86efac] flex items-center gap-1"><BadgeCheck size={12} /> {price.pricingModel === 'local' ? 'Локально' : 'Бесплатно'}</span>
            ) : (
              <span className="text-[var(--color-ink-2)]">Платный</span>
            )}
            {provider.connected && (
              <span className="inline-flex items-center gap-1 text-[#86efac]">· подключён</span>
            )}
          </div>
        </div>
      </div>
      {isFree ? (
        <div className="text-[12px] text-[var(--color-ink-2)] leading-snug flex-1">{price.note}</div>
      ) : (
        <div className="grid grid-cols-2 gap-2 text-[12.5px] flex-1">
          <div className="rounded-lg border border-[var(--color-line)] px-2.5 py-1.5">
            <div className="text-[10.5px] uppercase tracking-wide text-[var(--color-ink-3)]">Вход</div>
            <div className="font-semibold text-[14px]">{price.input !== undefined ? `~$${price.input} / 1M` : 'по тарифу'}</div>
          </div>
          <div className="rounded-lg border border-[var(--color-line)] px-2.5 py-1.5">
            <div className="text-[10.5px] uppercase tracking-wide text-[var(--color-ink-3)]">Выход</div>
            <div className="font-semibold text-[14px]">{price.output !== undefined ? `~$${price.output} / 1M` : 'по тарифу'}</div>
          </div>
        </div>
      )}
      <div className="flex items-center justify-between gap-2">
        <span className="text-[11.5px] text-[var(--color-ink-3)]">{price.note}</span>
        {price.freeKeyUrl && (
          <a className="nx-btn h-7 text-[11.5px] px-2.5 flex-none" href={price.freeKeyUrl} target="_blank" rel="noreferrer">
            <ExternalLink size={12} /> Бесплатный ключ
          </a>
        )}
      </div>
    </div>
  );
}

function PricingTab({ providers }: { providers: ProviderView[] }) {
  const withPrice = providers.filter((p) => PROVIDER_PRICES[p.id]);
  const free = withPrice.filter((p) => {
    const m = PROVIDER_PRICES[p.id]?.pricingModel;
    return m === 'free' || m === 'local';
  });
  return (
    <div className="nx-fade-in">
      <div className="mb-4">
        <h2 className="text-[19px] font-bold flex items-center gap-2">
          <Coins size={19} className="text-[var(--accent)]" /> Тарифы провайдеров
        </h2>
        <p className="text-[13px] text-[var(--color-ink-2)] mt-1">
          Ориентировочные цены за 1 млн токенов (USD). Проверяйте актуальные тарифы на официальных сайтах провайдеров.
          Бесплатные ключи — по ссылкам в карточках.
        </p>
      </div>

      <div className="grid md:grid-cols-2 xl:grid-cols-3 gap-3 mb-5">
        {withPrice.map((p) => <ProviderPriceRow key={p.id} provider={p} />)}
      </div>

      <div className="nx-card p-4 mb-4" style={{ borderColor: 'rgba(34,197,94,0.25)', background: 'rgba(34,197,94,0.05)' }}>
        <div className="text-[13.5px] font-semibold text-[#86efac] flex items-center gap-2">
          <Sparkles size={15} /> Бесплатные провайдеры
        </div>
        <p className="text-[12.5px] text-[var(--color-ink-2)] mt-1.5">
          {free.length} из {withPrice.length} провайдеров — бесплатно или локально. Pollinations, Gemini, Groq, Cerebras, SambaNova, SiliconFlow и OpenRouter (модели :free) дают
          бесплатные ключи без карты. Локальные модели (Ollama, LM Studio, vLLM, LocalAI) не требуют оплаты вообще.
        </p>
      </div>

      <p className="text-[11.5px] text-[var(--color-ink-3)]">
        Цены указаны приблизительно и не являются тарифным планом. Источник — официальная документация (проверено 25.12.2026).
      </p>
    </div>
  );
}
