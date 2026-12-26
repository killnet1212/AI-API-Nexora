import { useCallback, useEffect, useState } from 'react';
import { Search, Plus, Trash2, RefreshCw, Database } from 'lucide-react';
import { ProviderIcon } from '../../components/icons/ProviderIcons';
import { apiGet, apiSend } from '../../lib/api';
import { invalidateModels } from '../../components/chat/ModelPicker';
import { useUi } from '../../lib/store';

interface PView {
  id: string;
  name: string;
  models: string[];
  fetched: string[];
  modelsSource?: string;
  connected: boolean;
}

export default function ModelsTab() {
  const toast = useUi((s) => s.toast);
  const [providers, setProviders] = useState<PView[]>([]);
  const [q, setQ] = useState('');
  const [onlyMine, setOnlyMine] = useState(false);
  const [adding, setAdding] = useState(false);
  const [newPid, setNewPid] = useState('');
  const [newModel, setNewModel] = useState('');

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
      <div className="flex flex-wrap items-center gap-3 mb-4">
        <div className="relative flex-1 min-w-[240px] max-w-[380px]">
          <Search size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[var(--color-ink-3)]" />
          <input
            className="nx-input pl-10"
            placeholder="Поиск модели или провайдера..."
            value={q}
            onChange={(e) => setQ(e.target.value)}
          />
        </div>
        <button className={`nx-chip ${onlyMine ? 'active' : ''}`} onClick={() => setOnlyMine((v) => !v)}>
          Только мои
        </button>
        <button className="nx-chip" onClick={load}>
          <RefreshCw size={13} /> Обновить
        </button>
        <button className="nx-btn nx-btn-primary ml-auto" onClick={() => setAdding((v) => !v)}>
          <Plus size={15} /> Добавить модель
        </button>
      </div>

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
    </div>
  );
}
