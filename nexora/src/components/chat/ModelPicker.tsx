import { useEffect, useMemo, useState } from 'react';
import { ChevronDown, Check, PlugZap, Search, RefreshCw } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { ProviderIcon } from '../icons/ProviderIcons';
import { apiGet } from '../../lib/api';
import { usePop } from '../../lib/popover';
import PopoverPanel from '../ui/PopoverPanel';

/** Отображение id модели как в референсе: gpt-4o → GPT-4o */
function prettyModel(v: string) {
  if (!v) return '';
  return v.startsWith('gpt') ? 'GPT' + v.slice(3) : v;
}

interface ModelsResp {
  connected: { providerId: string; name: string; models: string[] }[];
  catalog: { providerId: string; name: string; models: string[]; keyless?: boolean }[];
}

let cache: ModelsResp | null = null;
let inflight: Promise<ModelsResp> | null = null;

export function fetchModels(force = false): Promise<ModelsResp> {
  if (!force && cache) return Promise.resolve(cache);
  if (!inflight) {
    inflight = apiGet<ModelsResp>('/api/models')
      .then((r) => {
        cache = r;
        return r;
      })
      .finally(() => {
        inflight = null;
      });
  }
  return inflight;
}

export function invalidateModels() {
  cache = null;
}

/** Заголовок группы без дублирования суффикса («· бесплатно» уже может быть в name). */
function groupTitle(name: string, keyless?: boolean) {
  const clean = name.replace(/\s*·\s*(бесплатно|без ключа)\s*/gi, ' ').trim();
  return keyless ? `${clean} · бесплатно` : `${clean} · без ключа`;
}

export default function ModelPicker({
  value,
  onChange,
  align = 'top',
  compact = false,
}: {
  value: string;
  onChange: (m: string) => void;
  align?: 'top' | 'bottom';
  compact?: boolean;
}) {
  const pop = usePop('model-picker');
  const [data, setData] = useState<ModelsResp | null>(cache);
  const [query, setQuery] = useState('');
  const [loading, setLoading] = useState(!cache);
  const nav = useNavigate();

  useEffect(() => {
    let alive = true;
    fetchModels()
      .then((r) => alive && setData(r))
      .catch(() => alive && setData({ connected: [], catalog: [] }))
      .finally(() => alive && setLoading(false));
    return () => {
      alive = false;
    };
  }, []);

  const connectedIds = useMemo(
    () => new Set((data?.connected || []).map((c) => c.providerId)),
    [data],
  );

  const q = query.trim().toLowerCase();
  const filter = (models: string[]) => (q ? models.filter((m) => m.toLowerCase().includes(q)) : models);

  const connected = (data?.connected || []).map((g) => ({ ...g, models: filter(g.models) })).filter((g) => g.models.length);
  const catalog = (data?.catalog || [])
    .filter((g) => !connectedIds.has(g.providerId))
    .map((g) => ({ ...g, models: filter(g.models) }))
    .filter((g) => g.models.length > 0)
    .slice(0, q ? 30 : 6);

  return (
    <div className="relative">
      <button
        data-pop="model-picker"
        aria-expanded={pop.isOpen}
        onClick={(e) => pop.toggle(e.currentTarget)}
        className={`flex items-center gap-2 rounded-xl border border-[var(--color-line)] bg-[rgba(255,255,255,0.04)] hover:bg-[rgba(255,255,255,0.08)] transition-colors ${
          compact ? 'h-[58px] px-4 text-[20px]' : 'h-12 px-4 text-[18px]'
        }`}
        title="Выбор модели"
      >
        <span className="font-medium max-w-[160px] truncate">{prettyModel(value) || 'модель'}</span>
        <ChevronDown size={15} className={`text-[var(--color-ink-3)] transition-transform ${pop.isOpen ? 'rotate-180' : ''}`} />
      </button>

      {pop.isOpen && (
        <PopoverPanel
          id="model-picker"
          closing={pop.closing}
          onClose={pop.close}
          title="Выбор модели"
          meta={
            <span className="text-[11px] text-[var(--color-ink-3)] font-normal">
              {loading ? '' : `${(data?.connected || []).reduce((a, c) => a + c.models.length, 0)} доступно`}
            </span>
          }
          side={align === 'top' ? 'top' : 'bottom'}
          align="right"
          width={320}
          className="overflow-hidden"
        >
          {/* поиск */}
          <div className="px-3 py-2 border-b border-[var(--color-line)]">
            <div
              className="flex items-center gap-2 h-9 px-3 rounded-lg"
              style={{ background: '#181818', border: '1px solid var(--color-line)' }}
            >
              <Search size={14} className="text-[var(--color-ink-3)] flex-none" />
              <input
                className="flex-1 bg-transparent outline-none text-[13px] min-w-0 placeholder:text-[var(--color-ink-3)]"
                placeholder="Поиск по моделям…"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
              />
              {query && (
                <button
                  className="text-[var(--color-ink-3)] hover:text-white flex-none text-[15px] leading-none"
                  onClick={() => setQuery('')}
                  aria-label="Очистить поиск"
                >
                  ×
                </button>
              )}
            </div>
          </div>

          <div className="max-h-[320px] overflow-y-auto py-1.5">
            {loading && (
              <div className="px-4 py-6 flex items-center justify-center gap-2.5 text-[13px] text-[var(--color-ink-3)]">
                <RefreshCw size={15} className="animate-spin text-[var(--accent)]" />
                Загрузка моделей…
              </div>
            )}
            {!loading && connected.length === 0 && catalog.length === 0 && (
              <div className="px-4 py-5 text-center text-[13px] text-[var(--color-ink-3)]">
                {q ? 'Ничего не найдено' : 'Модели недоступны'}
              </div>
            )}
            {!loading && connected.length === 0 && catalog.length > 0 && !q && (
              <div className="px-4 pb-2 pt-1 text-[12.5px] text-[var(--color-ink-3)]">
                Ключи не подключены — ниже бесплатный мозг без ключа
              </div>
            )}
            {!loading &&
              connected.map((group) => (
                <Group
                  key={group.providerId}
                  title={group.name}
                  providerId={group.providerId}
                  models={group.models}
                  value={value}
                  onPick={(m) => {
                    onChange(m);
                    pop.close();
                  }}
                  connected
                />
              ))}
            {!loading &&
              catalog.map((group) => (
                <Group
                  key={group.providerId}
                  title={groupTitle(group.name, group.keyless)}
                  providerId={group.providerId}
                  models={group.models}
                  value={value}
                  onPick={(m) => {
                    onChange(m);
                    pop.close();
                  }}
                />
              ))}
          </div>
          <button
            className="w-full h-10 border-t border-[var(--color-line)] text-[12.5px] text-[var(--color-ink-2)] hover:bg-[rgba(255,255,255,0.04)] flex items-center justify-center gap-1.5"
            onClick={() => {
              pop.close();
              nav('/api-manager');
            }}
          >
            <PlugZap size={13} /> Управление API-ключами
          </button>
        </PopoverPanel>
      )}
    </div>
  );
}

function Group({
  title,
  providerId,
  models,
  value,
  onPick,
  connected,
}: {
  title: string;
  providerId: string;
  models: string[];
  value: string;
  onPick: (m: string) => void;
  connected?: boolean;
}) {
  return (
    <div className="mb-1">
      <div className="px-4 py-1.5 flex items-center gap-2 text-[11px] font-semibold tracking-wide uppercase text-[#6f6f6f]">
        <ProviderIcon id={providerId} size={13} />
        <span className="truncate">{title}</span>
      </div>
      {models.map((m) => (
        <button
          key={m}
          className={`w-full flex items-center gap-2.5 px-4 h-9 text-[13px] text-left transition-colors ${
            m === value ? 'bg-[rgba(255,133,0,0.12)] text-white' : 'text-[var(--color-ink-2)] hover:bg-[rgba(255,255,255,0.04)]'
          } ${connected ? '' : 'opacity-60'}`}
          onClick={() => onPick(m)}
        >
          <span className="flex-1 truncate font-mono text-[12.5px]">{m}</span>
          {m === value && <Check size={14} className="text-[var(--accent)]" />}
        </button>
      ))}
    </div>
  );
}
