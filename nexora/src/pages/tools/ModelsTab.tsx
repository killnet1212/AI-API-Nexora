import { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Plus, Trash2, RefreshCw, Database, BadgeCheck, ExternalLink, Wallet, KeyRound, Search } from 'lucide-react';
import { ProviderIcon } from '../../components/icons/ProviderIcons';
import { apiGet, apiSend } from '../../lib/api';
import { invalidateModels } from '../../components/chat/ModelPicker';
import { useUi } from '../../lib/store';
import { PROVIDER_PRICES } from '../../lib/providerPrices';
import { PROVIDERS as PROVIDER_META } from '../../lib/providers';

interface PView {
  id: string;
  name: string;
  models: string[];
  fetched: string[];
  modelsSource?: string;
  connected: boolean;
}

const providersCacheNames: Record<string, string> = {};

const VIEWS = [
  { id: 'models', label: 'Модели' },
  { id: 'prices', label: 'Цены и API-ключи' },
] as const;

type View = (typeof VIEWS)[number]['id'];

function Toggle({ view, setView }: { view: View; setView: (v: View) => void }) {
  return (
    <div className="flex items-center p-1 rounded-xl border border-[var(--color-line)] bg-[rgba(255,255,255,0.03)] w-fit">
      {VIEWS.map((v) => (
        <button
          key={v.id}
          onClick={() => setView(v.id)}
          className={`h-9 px-4 rounded-lg text-[13px] font-semibold flex items-center gap-2 transition-colors ${
            view === v.id
              ? 'bg-[rgba(255,138,30,0.16)] text-white'
              : 'text-[var(--color-ink-2)] hover:text-white'
          }`}
        >
          {v.id === 'prices' && <Wallet size={15} className={view === 'prices' ? 'text-[var(--accent)]' : ''} />}
          {v.label}
        </button>
      ))}
    </div>
  );
}

function PriceSection({ query }: { query: string }) {
  const q = query.trim().toLowerCase();
  const rows = Object.entries(PROVIDER_PRICES).filter(([id]) => {
    if (!q) return true;
    const name = (providersCacheNames[id] || id).toLowerCase();
    return name.includes(q) || id.toLowerCase().includes(q);
  });
  return (
    <div>
      <div className="nx-card px-4 py-3.5 mb-3 flex items-center gap-3">
        <span className="w-9 h-9 rounded-xl grid place-items-center flex-none" style={{ background: 'rgba(255,138,30,0.12)', border: '1px solid rgba(255,138,30,0.3)', color: 'var(--accent)' }}>
          <Wallet size={17} />
        </span>
        <div className="min-w-0">
          <h3 className="text-[15px] font-bold leading-tight">Цены API-ключей и токенов</h3>
          <p className="text-[11.5px] text-[var(--color-ink-3)] mt-0.5">USD за 1 млн входных и выходных токенов · ориентировочно — перед оплатой сверяйтесь с тарифами провайдера</p>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
        {rows.map(([id, price]) => {
          const keyless = price.pricingModel === 'free' || price.pricingModel === 'local';
          const name = providersCacheNames[id] || id;
          const meta = PROVIDER_META.find((m) => m.id === id);
          return (
            <div key={id} className="nx-card p-3.5">
              <div className="flex items-center gap-2.5">
                <span className="w-8 h-8 rounded-lg grid place-items-center flex-none" style={{ background: 'rgba(255,255,255,0.05)', border: '1px solid var(--color-line)' }}>
                  <ProviderIcon id={id} size={16} />
                </span>
                <span className="font-semibold text-[13.5px] truncate">{name}</span>
                {keyless ? (
                  <span className="ml-auto nx-badge flex-none" style={{ background: 'rgba(34,197,94,0.12)', color: '#86efac' }}>
                    <BadgeCheck size={11} /> {price.pricingModel === 'local' ? 'Локально' : 'Бесплатно'}
                  </span>
                ) : (
                  <span className="ml-auto text-[11px] text-[var(--color-ink-3)]">Платно</span>
                )}
              </div>
              {keyless ? (
                <p className="text-[11.5px] text-[var(--color-ink-2)] mt-2 leading-snug">{price.note}</p>
              ) : (
                <div className="grid grid-cols-2 gap-2 mt-2 text-[12px]">
                  <div className="rounded-lg border border-[var(--color-line)] px-2 py-1.5">
                    <div className="text-[10px] uppercase tracking-wide text-[var(--color-ink-3)]">Вход</div>
                    <div className="font-semibold text-[13.5px]">{price.input !== undefined ? `~$${price.input} / 1M` : 'по тарифу'}</div>
                  </div>
                  <div className="rounded-lg border border-[var(--color-line)] px-2 py-1.5">
                    <div className="text-[10px] uppercase tracking-wide text-[var(--color-ink-3)]">Выход</div>
                    <div className="font-semibold text-[13.5px]">{price.output !== undefined ? `~$${price.output} / 1M` : 'по тарифу'}</div>
                  </div>
                </div>
              )}
              <div className="flex items-center justify-between gap-2 mt-2.5">
                <span className="text-[10.5px] text-[var(--color-ink-3)] leading-snug truncate">{price.note}</span>
                <div className="flex items-center gap-1.5 flex-none">
                  {keyless && price.freeKeyUrl && (
                    <a className="text-[11px] font-semibold text-[var(--accent)] flex items-center gap-1 px-2 py-1 rounded-md hover:bg-[rgba(255,138,30,0.12)] transition-colors" href={price.freeKeyUrl} target="_blank" rel="noreferrer">
                      <ExternalLink size={11} /> Получить ключ
                    </a>
                  )}
                  {meta?.site && (
                    <a className="text-[11px] font-semibold text-[var(--accent)] flex items-center gap-1 px-2 py-1 rounded-md hover:bg-[rgba(255,138,30,0.12)] transition-colors" href={meta.site} target="_blank" rel="noreferrer">
                      <ExternalLink size={11} /> Сайт
                    </a>
                  )}
                  {meta?.docs && (
                    <a className="text-[11px] font-semibold text-[var(--color-ink-2)] flex items-center gap-1 px-2 py-1 rounded-md hover:bg-[rgba(255,255,255,0.07)] hover:text-white transition-colors" href={meta.docs} target="_blank" rel="noreferrer">
                      <ExternalLink size={11} /> Документация
                    </a>
                  )}
                </div>
              </div>
            </div>
          );
        })}
      </div>
      {rows.length === 0 && (
        <div className="nx-card py-12 text-center text-[13.5px] text-[var(--color-ink-3)]">
          Ничего не найдено — измените запрос или перейдите к каталогу моделей
        </div>
      )}
      <div className="mt-3 text-[12px] text-[var(--color-ink-3)]">
        Как получить ключ: откройте официальный сайт провайдера → <b>API Keys / Create key</b> → создайте ключ → вставьте его в «API Manager».
        Цены ориентировочные — перед оплатой сверяйтесь с тарифами провайдера.
      </div>
    </div>
  );
}

export default function ModelsTab() {
  const toast = useUi((s) => s.toast);
  const nav = useNavigate();
  const [providers, setProviders] = useState<PView[]>([]);
  const [q, setQ] = useState('');
  const [onlyMine, setOnlyMine] = useState(false);
  const [adding, setAdding] = useState(false);
  const [newPid, setNewPid] = useState('');
  const [newModel, setNewModel] = useState('');
  const [view, setView] = useState<View>('models');

  const load = useCallback(() => {
    apiGet<{ providers: PView[] }>('/api/providers')
      .then((r) => {
        setProviders(r.providers);
        if (!newPid && r.providers.length) setNewPid(r.providers[0].id);
      })
      .catch(() => toast('Не удалось загрузить каталог', 'error'));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [toast]);

  useEffect(() => {
    load();
  }, [load]);

  useEffect(() => {
    for (const p of providers) providersCacheNames[p.id] = p.name;
  }, [providers]);

  const rows = providers.flatMap((p) =>
    (onlyMine ? p.fetched : p.models).map((m) => ({
      key: `${p.id}:${m}`,
      model: m,
      providerId: p.id,
      provider: p.name,
      mine: p.fetched.includes(m),
      source: p.modelsSource,
    })),
  );
  const shown = rows.filter(
    (r) =>
      !q.trim() ||
      r.model.toLowerCase().includes(q.trim().toLowerCase()) ||
      r.provider.toLowerCase().includes(q.trim().toLowerCase()),
  );

  const add = async () => {
    if (!newPid || !newModel.trim()) return;
    try {
      await apiSend('/api/models/manual', 'POST', { providerId: newPid, model: newModel.trim() });
      setNewModel('');
      invalidateModels();
      toast('Модель добавлена', 'ok');
      load();
    } catch (e: any) {
      toast(e.message, 'error');
    }
  };

  const remove = async (providerId: string, model: string) => {
    await apiSend('/api/models/manual', 'DELETE', { providerId, model });
    invalidateModels();
    toast('Модель удалена из вашего каталога', 'ok');
    load();
  };

  return (
    <div className="nx-fade-in">
      {/* view toggle */}
      <div className="mb-3">
        <Toggle view={view} setView={setView} />
      </div>

      {/* search + filters (below the toggle) */}
      <div className="flex flex-wrap items-center gap-2 mb-4">
        <label className="relative flex-1 min-w-[240px]">
          <Search size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[var(--color-ink-3)]" />
          <input
            className="nx-input w-full h-11 pl-10"
            placeholder="Поиск модели или провайдеров..."
            value={q}
            onChange={(e) => setQ(e.target.value)}
          />
        </label>
        {view === 'models' && (
          <>
            <button
              className="nx-btn nx-btn-primary flex-none h-11"
              onClick={() => setAdding((v) => !v)}
            >
              <Plus size={15} /> Добавить модель
            </button>
            <button className={`nx-chip flex-none ${onlyMine ? 'active' : ''}`} onClick={() => setOnlyMine((v) => !v)}>
              Только мои
            </button>
          </>
        )}
        <button
          className="nx-chip flex-none"
          onClick={load}
        >
          <RefreshCw size={13} /> Обновить
        </button>
        <button className="nx-chip flex-none" onClick={() => nav('/tools/guides')}>
          <KeyRound size={13} /> Гайды по ключам
        </button>
      </div>

      {view === 'models' ? (
        <>
          {adding && (
            <div className="nx-card p-4 mb-4 flex flex-wrap items-end gap-3 nx-pop-in">
              <label className="block">
                <span className="block text-[12px] text-[var(--color-ink-2)] mb-1.5">Провайдер</span>
                <select className="nx-input h-10 w-56" value={newPid} onChange={(e) => setNewPid(e.target.value)}>
                  {providers.map((p) => (
                    <option key={p.id} value={p.id} style={{ background: '#141417' }}>
                      {p.name}
                    </option>
                  ))}
                </select>
              </label>
              <label className="block flex-1 min-w-[220px]">
                <span className="block text-[12px] text-[var(--color-ink-2)] mb-1.5">ID модели (как в API провайдера)</span>
                <input
                  className="nx-input h-10 font-mono"
                  placeholder="например: gpt-4o-mini"
                  value={newModel}
                  onChange={(e) => setNewModel(e.target.value)}
                  onKeyDown={(e) => e.key === 'Enter' && add()}
                />
              </label>
              <button className="nx-btn nx-btn-primary h-10" onClick={add}>
                Добавить
              </button>
            </div>
          )}

          <div className="text-[12px] text-[var(--color-ink-3)] mb-2">
            {shown.length} моделей{onlyMine ? ' из вашего каталога' : ' в каталоге'}
          </div>
          <div className="nx-card overflow-hidden">
            <div className="grid grid-cols-[1.6fr_1fr_110px_80px] gap-3 px-5 py-3 text-[11px] uppercase tracking-wider text-[var(--color-ink-3)] bg-[rgba(255,255,255,0.03)] border-b border-[var(--color-line)]">
              <span>Модель</span>
              <span>Провайдер</span>
              <span>Источник</span>
              <span />
            </div>
            <div className="max-h-[56vh] overflow-y-auto divide-y divide-[var(--color-line)]">
              {shown.length === 0 && (
                <div className="py-14 text-center text-[13.5px] text-[var(--color-ink-3)]">
                  <Database size={30} className="mx-auto mb-3 opacity-50" />
                  Каталог пуст — добавьте модель вручную или подключите ключ провайдера
                </div>
              )}
              {shown.map((r) => (
                <div key={r.key} className="grid grid-cols-[1.6fr_1fr_110px_80px] gap-3 px-5 py-3 items-center text-[13.5px] hover:bg-[rgba(255,255,255,0.025)]">
                  <span className="font-mono text-[13px] truncate">{r.model}</span>
                  <span className="flex items-center gap-2.5 truncate text-[var(--color-ink-2)]">
                    <ProviderIcon id={r.providerId} size={17} /> {r.provider}
                  </span>
                  <span>
                    {r.mine ? (
                      <span className="nx-badge" style={{ background: 'rgba(255,138,30,0.15)', color: 'var(--accent)' }}>
                        моя
                      </span>
                    ) : (
                      <span className="nx-badge bg-[rgba(255,255,255,0.07)] text-[var(--color-ink-2)]" title={r.source || ''}>
                        каталожная
                      </span>
                    )}
                  </span>
                  <span className="text-right">
                    {r.mine && (
                      <button
                        className="w-8 h-8 rounded-lg grid place-items-center text-[var(--color-err)] hover:bg-[rgba(239,68,68,0.12)]"
                        onClick={() => remove(r.providerId, r.model)}
                      >
                        <Trash2 size={14} />
                      </button>
                    )}
                  </span>
                </div>
              ))}
            </div>
          </div>
          <div className="mt-3 text-[12.5px] text-[var(--color-ink-3)]">
            «Каталожные» модели взяты из официальной документации провайдеров (см. источник при подключении ключа — реальный
            запрос GET /models). Доступность конкретной модели уточняйте у своего провайдера.
          </div>
        </>
      ) : (
        <PriceSection query={q} />
      )}
    </div>
  );
}
