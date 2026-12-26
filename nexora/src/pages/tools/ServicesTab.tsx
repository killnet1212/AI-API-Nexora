import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Server, Radio, Newspaper, FolderTree, Puzzle, Terminal, ArrowRight, RefreshCw,
  Search, Filter, Settings2, KeyRound, Trash2, Play, Square, ExternalLink, History,
  Activity, X, Check, AlertTriangle, Globe2, CloudSun, Coins, MapPin, Clock,
  Code2, Image as ImageIcon, Languages, Boxes, ChevronDown, Lock, Eye, EyeOff,
} from 'lucide-react';
import { apiGet, apiSend } from '../../lib/api';
import Modal from '../../components/ui/Modal';

interface Health { ok: boolean; version: string; uptime: number; keys: number; providersConnected: number; live: boolean }
interface LiveStatus { running: boolean; port?: number; startedAt?: number }
interface ToolParameter { type: string; description?: string; enum?: string[]; min?: number; max?: number; maxLength?: number }
interface Tool {
  id: string; name: string; category: string; description: string; site: string; docs: string;
  auth: string; requiresKey: boolean; optionalKey: boolean; implemented: boolean;
  parameters: { type: 'object'; properties: Record<string, ToolParameter>; required?: string[] };
  testArgs: Record<string, unknown>; enabled: boolean; hasKey: boolean; connected: boolean;
  status: 'ready' | 'connected' | 'key-required' | 'disabled' | 'unimplemented';
  lastTest: { ok: boolean; ts: number; status: number } | null; masked: string;
}
interface HistoryRow { id: string; ts: number; toolId: string; status: string; statusCode: number; latencyMs: number; error?: string }
interface Monitoring { total: number; last24h: number; errors: number; active: number; cacheEntries: number; byTool: { toolId: string; count: number }[]; confirmedLimits: unknown[] }

const CATEGORY_LABELS: Record<string, string> = {
  all: 'Все', weather: 'Погода', finance: 'Финансы', geo: 'География', time: 'Время',
  info: 'Информация', dev: 'Разработка', media: 'Медиа', text: 'Языки', extra: 'Дополнительно',
};
const CATEGORY_ICONS: Record<string, any> = {
  weather: CloudSun, finance: Coins, geo: MapPin, time: Clock, info: Globe2,
  dev: Code2, media: ImageIcon, text: Languages, extra: Puzzle,
};
const STATUS_LABEL: Record<string, string> = {
  ready: 'готов', connected: 'проверен', 'key-required': 'нужен ключ', disabled: 'отключён', unimplemented: 'не реализовано',
};

export default function ServicesTab() {
  const nav = useNavigate();
  const [health, setHealth] = useState<Health | null>(null);
  const [live, setLive] = useState<LiveStatus | null>(null);
  const [files, setFiles] = useState(0);
  const [newsTs, setNewsTs] = useState<number | null>(null);
  const [tools, setTools] = useState<Tool[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState('all');
  const [selected, setSelected] = useState<Tool | null>(null);
  const [form, setForm] = useState<Record<string, any>>({});
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<any>(null);
  const [error, setError] = useState('');
  const [retryAfter, setRetryAfter] = useState<number | undefined>();
  const [notice, setNotice] = useState('');
  const [secret, setSecret] = useState('');
  const [showSecret, setShowSecret] = useState(false);
  const [panel, setPanel] = useState<'history' | 'monitoring' | null>(null);
  const [panelLoading, setPanelLoading] = useState(false);
  const [history, setHistory] = useState<HistoryRow[]>([]);
  const [monitoring, setMonitoring] = useState<Monitoring | null>(null);
  const abortRef = useRef<AbortController | null>(null);

  const loadInternal = () => {
    apiGet<Health>('/api/health').then(setHealth).catch(() => setHealth(null));
    apiGet<LiveStatus>('/api/live/status').then(setLive).catch(() => setLive(null));
    apiGet<{ rows: any[] }>('/api/fs/recent').then((r) => setFiles(r.rows.length)).catch(() => undefined);
    apiGet<{ items: any[] }>('/api/news').then((r) => setNewsTs(r.items.length ? Date.now() : null)).catch(() => setNewsTs(null));
  };
  const loadTools = async () => {
    setLoading(true); setLoadError('');
    try {
      const r = await apiGet<{ tools: Tool[] }>('/api/tools');
      setTools(r.tools);
    } catch (e: any) { setLoadError(e.message || 'Не удалось загрузить каталог'); }
    finally { setLoading(false); }
  };
  useEffect(() => { loadInternal(); loadTools(); }, []);
  useEffect(() => () => abortRef.current?.abort(), []);

  const filtered = useMemo(() => tools.filter((t) => {
    const matchesCategory = category === 'all' || t.category === category;
    const q = query.trim().toLowerCase();
    return matchesCategory && (!q || `${t.name} ${t.description} ${t.id}`.toLowerCase().includes(q));
  }), [tools, category, query]);
  const counts = useMemo(() => ({
    total: tools.length,
    ready: tools.filter((t) => t.implemented).length,
    connected: tools.filter((t) => t.connected).length,
    keys: tools.filter((t) => t.requiresKey).length,
    pending: tools.filter((t) => !t.implemented).length,
  }), [tools]);

  const flash = (message: string) => { setNotice(message); window.setTimeout(() => setNotice(''), 4500); };
  const openTool = (tool: Tool) => {
    abortRef.current?.abort();
    setSelected(tool); setForm({ ...tool.testArgs }); setResult(null); setError(''); setRetryAfter(undefined); setSecret(''); setShowSecret(false);
  };
  const closeTool = () => { abortRef.current?.abort(); setSelected(null); setBusy(false); };
  const toggle = async (tool: Tool) => {
    if (!tool.implemented) return;
    try {
      await apiSend(`/api/tools/${tool.id}`, 'PATCH', { enabled: !tool.enabled });
      setTools((rows) => rows.map((t) => t.id === tool.id ? { ...t, enabled: !t.enabled, status: !t.enabled ? 'ready' : 'disabled' } : t));
      if (selected?.id === tool.id) setSelected({ ...selected, enabled: !selected.enabled });
      flash(!tool.enabled ? `${tool.name} включён для AI` : `${tool.name} отключён для AI`);
    } catch (e: any) { setError(e.message || 'Не удалось изменить настройку'); }
  };
  const runTool = async () => {
    if (!selected || busy) return;
    const controller = new AbortController(); abortRef.current = controller;
    setBusy(true); setError(''); setResult(null); setRetryAfter(undefined);
    try {
      const r = await apiSend<{ data: unknown; cached: boolean; latencyMs: number }>(`/api/tools/${selected.id}/run`, 'POST', { args: form }, controller.signal);
      setResult(r); flash(r.cached ? 'Результат взят из кэша' : 'Запрос выполнен');
      const fresh = await apiGet<{ tools: Tool[] }>('/api/tools'); setTools(fresh.tools);
    } catch (e: any) {
      setError(e.message || 'Запрос не выполнен'); setRetryAfter(e.data?.retryAfter);
      const fresh = await apiGet<{ tools: Tool[] }>('/api/tools').catch(() => null); if (fresh) setTools(fresh.tools);
    } finally { setBusy(false); abortRef.current = null; }
  };
  const saveKey = async () => {
    if (!selected || !secret.trim()) return;
    setBusy(true); setError('');
    try {
      await apiSend(`/api/tools/${selected.id}/key`, 'POST', { secret });
      setSecret(''); flash('Ключ сохранён на сервере. Полный ключ не отображается.');
      const fresh = await apiGet<{ tools: Tool[] }>('/api/tools'); setTools(fresh.tools);
      const updated = fresh.tools.find((t) => t.id === selected.id); if (updated) setSelected(updated);
    } catch (e: any) { setError(e.message || 'Не удалось сохранить ключ'); }
    finally { setBusy(false); }
  };
  const removeKey = async () => {
    if (!selected) return;
    setBusy(true);
    try {
      await apiSend(`/api/tools/${selected.id}/key`, 'DELETE');
      flash('Ключ инструмента удалён; ключи API Manager не затронуты.');
      const fresh = await apiGet<{ tools: Tool[] }>('/api/tools'); setTools(fresh.tools);
      const updated = fresh.tools.find((t) => t.id === selected.id); if (updated) setSelected(updated);
    } catch (e: any) { setError(e.message || 'Не удалось удалить ключ'); }
    finally { setBusy(false); }
  };
  const openPanel = async (which: 'history' | 'monitoring') => {
    setPanel(which);
    setPanelLoading(true);
    setError('');
    try {
      const r = await apiGet<{ rows: HistoryRow[] }>('/api/tools/history').catch(() => ({ rows: [] as HistoryRow[] }));
      setHistory(Array.isArray(r.rows) ? r.rows : []);
      try {
        const m = await apiGet<Monitoring>('/api/tools/monitoring');
        setMonitoring(m && typeof m === 'object' ? { ...m, byTool: Array.isArray(m.byTool) ? m.byTool : [], confirmedLimits: Array.isArray(m.confirmedLimits) ? m.confirmedLimits : [] } : null);
      } catch {
        setMonitoring(null);
      }
    } finally {
      setPanelLoading(false);
    }
  };
  const clearHistory = async () => {
    await apiSend('/api/tools/history/clear', 'POST'); setHistory([]); setMonitoring((m) => m ? { ...m, total: 0, last24h: 0, errors: 0, byTool: [] } : m);
  };

  const internal = [
    { icon: Server, name: 'API-прокси Nexora', desc: 'Запросы к моделям идут через сервер: ключи не покидают устройство.', status: health?.ok ? 'онлайн' : 'офлайн', action: () => nav('/api-manager'), label: 'Открыть API Manager' },
    { icon: Radio, name: 'Live Server', desc: 'Запуск статических проектов из Code Studio с автообновлением.', status: live?.running ? `порт ${live.port}` : 'остановлен', action: () => nav('/code'), label: 'Открыть Code Studio' },
    { icon: Newspaper, name: 'Агрегатор новостей', desc: 'Реальные RSS-ленты об ИИ с кэшированием на 15 минут.', status: newsTs ? 'кэш актуален' : 'источники не опрошены', action: () => nav('/tools/news'), label: 'Смотреть новости' },
    { icon: FolderTree, name: 'Рабочая область файлов', desc: 'Дерево файлов проекта, редактирование и запуск команд.', status: `${files} недавних файлов`, action: () => nav('/code'), label: 'Открыть файлы' },
    { icon: Puzzle, name: 'Реестр MCP-серверов', desc: 'Управление внешними инструментами по Model Context Protocol.', status: 'готов', action: () => nav('/tools/mcp'), label: 'Управление MCP' },
    { icon: Terminal, name: 'Исполнитель команд', desc: 'Терминал рабочей области по разрешениям Центра безопасности.', status: 'по разрешениям', action: () => nav('/tools/debug'), label: 'Диагностика' },
  ];

  return (
    <div className="nx-fade-in max-w-[1240px]">
      <div className="flex flex-wrap items-start justify-between gap-3 mb-5">
        <div>
          <h2 className="text-[20px] font-bold">Сервисы платформы</h2>
          <p className="text-[13px] text-[var(--color-ink-2)] mt-1">Реальные API с серверной проверкой адресов, ключей и лимитов</p>
        </div>
        <div className="flex gap-2">
          <button className="nx-btn" onClick={() => openPanel('history')}><History size={15} /> История</button>
          <button className="nx-btn" onClick={() => openPanel('monitoring')}><Activity size={15} /> Мониторинг</button>
          <button className="nx-btn nx-btn-primary" onClick={() => { loadInternal(); loadTools(); }}><RefreshCw size={15} /> Обновить</button>
        </div>
      </div>

      {notice && <div className="mb-4 px-3.5 py-2.5 rounded-xl border border-[rgba(34,197,94,.25)] bg-[rgba(34,197,94,.08)] text-[13px] text-[#86efac] flex items-center gap-2"><Check size={15} />{notice}</div>}
      {loadError && <div className="mb-4 px-3.5 py-2.5 rounded-xl border border-[rgba(239,68,68,.25)] bg-[rgba(239,68,68,.08)] text-[13px] text-[#fca5a5]">{loadError}</div>}

      <div className="grid grid-cols-2 md:grid-cols-5 gap-2.5 mb-5">
        {[
          ['Всего APIs', counts.total], ['Интеграции реализованы', counts.ready], ['Проверены', counts.connected],
          ['Требуют ключ', counts.keys], ['В каталоге, не реализованы', counts.pending],
        ].map(([label, value]) => <div key={String(label)} className="nx-card px-3.5 py-3"><div className="text-[22px] font-bold">{value}</div><div className="text-[11.5px] text-[var(--color-ink-2)] mt-0.5">{label}</div></div>)}
      </div>

      <div className="flex flex-col lg:flex-row gap-3 mb-4">
        <label className="relative flex-1">
          <Search size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[var(--color-ink-3)]" />
          <input className="nx-input w-full pl-10" placeholder="Поиск сервиса, например погода или GitHub" value={query} onChange={(e) => setQuery(e.target.value)} />
        </label>
        <div className="flex items-center gap-2 text-[12.5px] text-[var(--color-ink-2)]"><Filter size={14} /> Найдено: <b className="text-white">{filtered.length}</b> из {tools.length}</div>
      </div>
      <div className="flex gap-2 overflow-x-auto pb-2 mb-4">
        {Object.entries(CATEGORY_LABELS).map(([id, label]) => <button key={id} onClick={() => setCategory(id)} className={`nx-chip flex-none ${category === id ? 'active' : ''}`}>{label}{id === 'all' ? ` · ${tools.length}` : ''}</button>)}
      </div>

      {loading ? <div className="nx-card p-8 text-center text-[var(--color-ink-2)]">Загрузка каталога…</div> : (
        <div className="grid md:grid-cols-2 xl:grid-cols-3 gap-3.5">
          {filtered.map((tool, i) => {
            const Icon = CATEGORY_ICONS[tool.category] || Boxes;
            return <div key={tool.id} className="nx-card nx-card-hover p-4 flex flex-col min-h-[205px]" style={{ animation: `nx-fade .3s ${Math.min(i, 10) * .025}s both` }}>
              <div className="flex items-start justify-between gap-2">
                <span className="w-10 h-10 rounded-xl grid place-items-center flex-none" style={{ background: 'rgba(255,138,30,.1)', border: '1px solid rgba(255,138,30,.25)', color: 'var(--accent)' }}><Icon size={19} /></span>
                <button role="switch" aria-checked={tool.enabled} aria-label={`${tool.name}: включить для AI`} disabled={!tool.implemented || (tool.requiresKey && !tool.hasKey)} onClick={() => toggle(tool)} className={`nx-switch ${tool.enabled ? 'on' : ''} disabled:opacity-35`}><span className="sr-only">{tool.name}</span></button>
              </div>
              <div className="flex items-center gap-2 mt-3"><span className="font-semibold text-[14.5px]">{tool.name}</span><span className={`nx-badge ${tool.status === 'connected' ? 'text-[#86efac]' : tool.status === 'unimplemented' ? 'text-[var(--color-ink-3)]' : tool.status === 'key-required' ? 'text-[#fbbf24]' : ''}`}>{STATUS_LABEL[tool.status]}</span></div>
              <p className="text-[12.5px] leading-snug text-[var(--color-ink-2)] mt-1.5 flex-1">{tool.description}</p>
              <div className="flex items-center justify-between gap-2 mt-3">
                <button className="text-[12px] text-[var(--accent)] hover:text-[var(--accent-hover)] flex items-center gap-1" onClick={() => openTool(tool)}>Подробности <ChevronDown size={13} /></button>
                <button className="nx-btn h-8 px-3 text-[12px]" disabled={!tool.implemented} onClick={() => openTool(tool)}>{tool.implemented ? 'Настроить' : 'В планах'}</button>
              </div>
            </div>;
          })}
        </div>
      )}
      {!loading && filtered.length === 0 && <div className="nx-card p-8 text-center text-[var(--color-ink-2)]">Ничего не найдено. Измените запрос или категорию.</div>}

      <div className="mt-8 mb-3 flex items-end justify-between"><div><h3 className="text-[16px] font-bold">Встроенные сервисы Nexora</h3><p className="text-[12.5px] text-[var(--color-ink-2)] mt-1">Существующие возможности платформы</p></div></div>
      <div className="grid md:grid-cols-2 xl:grid-cols-3 gap-3.5">
        {internal.map((s) => <div key={s.name} className="nx-card p-4 flex flex-col"><div className="flex items-center gap-3"><span className="w-9 h-9 rounded-lg grid place-items-center bg-[rgba(255,255,255,.04)] text-[var(--color-ink-2)]"><s.icon size={17} /></span><div className="font-semibold text-[14px]">{s.name}</div></div><p className="text-[12.5px] text-[var(--color-ink-2)] mt-3 flex-1">{s.desc}</p><div className="flex items-center justify-between mt-3"><span className="text-[11.5px] text-[var(--color-ink-3)]">{s.status}</span><button className="text-[12px] text-[var(--accent)] flex items-center gap-1" onClick={s.action}>{s.label} <ArrowRight size={13} /></button></div></div>)}
      </div>
      {health && <div className="mt-5 text-[12px] text-[var(--color-ink-3)]">Версия сервера {health.version} · аптайм {Math.floor(health.uptime / 60)} мин · ключей API Manager {health.keys}</div>}

      <Modal open={!!selected} onClose={closeTool} title={selected ? `${selected.name} · подключение и тест` : ''} width={700}>
        {selected && <div className="space-y-5">
          <div className="flex flex-wrap items-center gap-2"><span className="nx-badge">{CATEGORY_LABELS[selected.category]}</span><span className="nx-badge">{STATUS_LABEL[selected.status]}</span>{selected.hasKey && <span className="nx-badge text-[#86efac]"><Lock size={12} /> ключ сохранён</span>}</div>
          <p className="text-[13.5px] text-[var(--color-ink-2)] leading-relaxed">{selected.description}</p>
          <div className="flex flex-wrap gap-3 text-[12.5px]"><a className="text-[var(--accent)] flex items-center gap-1" href={selected.site} target="_blank" rel="noreferrer">Сайт <ExternalLink size={13} /></a><a className="text-[var(--accent)] flex items-center gap-1" href={selected.docs} target="_blank" rel="noreferrer">Документация <ExternalLink size={13} /></a></div>
          {!selected.implemented && <div className="rounded-xl border border-[rgba(245,158,11,.25)] bg-[rgba(245,158,11,.07)] p-3.5 text-[13px] text-[#fbbf24] flex gap-2"><AlertTriangle size={17} className="flex-none" /><span>{selected.requiresKey ? 'Для этого API нужен ключ, но интеграция ещё не реализована. Кнопка запуска отключена.' : 'Этот endpoint не прошёл проверку или интеграция ещё не реализована. Данные не подменяются.'}</span></div>}
          {selected.implemented && <>
            <div className="flex items-center justify-between rounded-xl border border-[var(--color-line)] p-3.5"><div><div className="text-[13.5px] font-semibold">Доступен для AI</div><div className="text-[12px] text-[var(--color-ink-2)] mt-0.5">AI может вызывать только включённые зарегистрированные инструменты</div></div><button role="switch" aria-checked={selected.enabled} disabled={selected.requiresKey && !selected.hasKey} onClick={() => toggle(selected)} className={`nx-switch ${selected.enabled ? 'on' : ''} disabled:opacity-35`} aria-label="Доступен для AI"></button></div>
            {selected.auth !== 'none' && <div className="rounded-xl border border-[var(--color-line)] p-4"><div className="flex items-center gap-2 font-semibold text-[14px]"><KeyRound size={16} className="text-[var(--accent)]" /> API-ключ сервиса</div><p className="text-[12px] text-[var(--color-ink-2)] mt-1">Хранится только на сервере в защищённом файле. Полный ключ в ответы API не попадает.</p><div className="flex gap-2 mt-3"><div className="relative flex-1"><input type={showSecret ? 'text' : 'password'} className="nx-input pr-10" placeholder={selected.hasKey ? `Сохранён: ${selected.masked}` : 'Вставьте ключ'} value={secret} onChange={(e) => setSecret(e.target.value)} /><button className="absolute right-2 top-1/2 -translate-y-1/2 nx-icon-btn" onClick={() => setShowSecret((v) => !v)}>{showSecret ? <EyeOff size={15} /> : <Eye size={15} />}</button></div><button className="nx-btn nx-btn-primary" disabled={!secret.trim() || busy} onClick={saveKey}>Сохранить</button></div>{selected.hasKey && <button className="nx-btn nx-btn-ghost mt-2 text-[var(--color-err)]" onClick={removeKey} disabled={busy}><Trash2 size={14} /> Удалить ключ этого сервиса</button>}</div>}
            <div><div className="text-[13.5px] font-semibold mb-3">Аргументы запроса</div><div className="grid sm:grid-cols-2 gap-3">{Object.entries(selected.parameters?.properties ?? {}).map(([key, rule]) => <label key={key} className="block"><span className="text-[12px] text-[var(--color-ink-2)]">{key}{selected.parameters.required?.includes(key) ? ' *' : ''}</span>{rule.enum ? <select className="nx-input mt-1.5 w-full" value={form[key] ?? rule.enum[0]} onChange={(e) => setForm((f) => ({ ...f, [key]: e.target.value }))}>{rule.enum.map((v) => <option key={v} value={v}>{v}</option>)}</select> : rule.type === 'boolean' ? <input type="checkbox" className="mt-2 accent-[var(--accent)]" checked={!!form[key]} onChange={(e) => setForm((f) => ({ ...f, [key]: e.target.checked }))} /> : <input type={rule.type === 'number' || rule.type === 'integer' ? 'number' : 'text'} step={rule.type === 'integer' ? 1 : 'any'} min={rule.min} max={rule.max} className="nx-input mt-1.5 w-full" value={form[key] ?? ''} onChange={(e) => setForm((f) => ({ ...f, [key]: rule.type === 'number' || rule.type === 'integer' ? Number(e.target.value) : e.target.value }))} />}{rule.description && <span className="text-[11px] text-[var(--color-ink-3)] mt-1 block">{rule.description}</span>}</label>)}{Object.keys(selected.parameters?.properties ?? {}).length === 0 && <div className="text-[13px] text-[var(--color-ink-2)]">Дополнительные аргументы не нужны.</div>}</div></div>
            <div className="flex flex-wrap gap-2"><button className="nx-btn nx-btn-primary" disabled={busy || (selected.requiresKey && !selected.hasKey)} onClick={runTool}>{busy ? <Square size={14} /> : <Play size={14} />}{busy ? 'Выполняется…' : 'Выполнить реальный запрос'}</button>{busy && <button className="nx-btn" onClick={() => abortRef.current?.abort()}><X size={14} /> Отменить</button>}<button className="nx-btn nx-btn-ghost" onClick={closeTool}>Закрыть</button></div>
            {selected.requiresKey && !selected.hasKey && <div className="text-[12px] text-[#fbbf24]">Сначала сохраните ключ. Запрос не будет отправлен без него.</div>}
          </>}
          {error && <div className="rounded-xl border border-[rgba(239,68,68,.25)] bg-[rgba(239,68,68,.08)] p-3 text-[13px] text-[#fca5a5]">{error}{retryAfter ? ` Retry-After: ${retryAfter} сек.` : ''}</div>}
          {result && <div><div className="flex items-center justify-between mb-2"><span className="text-[13px] font-semibold text-[#86efac]">Ответ провайдера {result.cached ? '· кэш' : ''} · {result.latencyMs} мс</span><button className="nx-icon-btn" onClick={() => setResult(null)}><X size={15} /></button></div><pre className="max-h-72 overflow-auto rounded-xl border border-[var(--color-line)] bg-black/40 p-3 text-[11.5px] leading-relaxed whitespace-pre-wrap break-words">{JSON.stringify(result.data, null, 2).slice(0, 16000)}</pre></div>}
        </div>}
      </Modal>

      <Modal open={!!panel} onClose={() => setPanel(null)} title={panel === 'history' ? 'История обращений к API' : 'Мониторинг инструментов'} width={700}>
        {panelLoading && <div className="py-12 text-center text-[var(--color-ink-2)]">Загрузка…</div>}
        {!panelLoading && panel === 'history' && <div><div className="flex justify-between items-center mb-4"><p className="text-[12.5px] text-[var(--color-ink-2)]">Сохраняются только время, сервис, статус и латентность — без аргументов, ответов и ключей.</p><button className="nx-btn nx-btn-ghost" onClick={clearHistory}><Trash2 size={14} /> Очистить</button></div><div className="space-y-2">{history.length === 0 && <div className="py-8 text-center text-[var(--color-ink-2)]">Пока нет обращений</div>}{history.map((row) => <div key={row.id} className="rounded-xl border border-[var(--color-line)] p-3 flex flex-wrap items-center gap-3"><span className={`w-2 h-2 rounded-full ${row.status === 'error' ? 'bg-[var(--color-err)]' : 'bg-[var(--color-ok)]'}`} /><div className="flex-1 min-w-[160px]"><div className="text-[13px] font-semibold">{tools.find((t) => t.id === row.toolId)?.name || row.toolId}</div><div className="text-[11.5px] text-[var(--color-ink-3)]">{new Date(row.ts).toLocaleString('ru-RU')} · HTTP {row.statusCode} · {row.latencyMs} мс</div></div><span className="text-[12px] text-[var(--color-ink-2)]">{row.status === 'error' ? row.error : row.status === 'cached' ? 'кэш' : 'успех'}</span></div>)}</div></div>}
        {!panelLoading && panel === 'monitoring' && !monitoring && (
          <div className="py-12 text-center text-[var(--color-ink-2)]">Мониторинг недоступен — повторите позже</div>
        )}
        {!panelLoading && panel === 'monitoring' && monitoring && <div className="space-y-4"><div className="grid grid-cols-2 sm:grid-cols-4 gap-2">{[['Всего', monitoring.total], ['За 24 часа', monitoring.last24h], ['Ошибки', monitoring.errors], ['Сейчас в работе', monitoring.active]].map(([l, v]) => <div key={String(l)} className="rounded-xl border border-[var(--color-line)] p-3"><div className="text-[21px] font-bold">{v}</div><div className="text-[11px] text-[var(--color-ink-2)]">{l}</div></div>)}</div><div className="text-[12.5px] text-[var(--color-ink-2)]">Записей в кэше: <b className="text-white">{monitoring.cacheEntries}</b>. Подтверждённые лимиты провайдеров: {monitoring.confirmedLimits.length ? 'показаны ниже' : 'не заявляются без данных провайдера'}.</div>{monitoring.byTool.length > 0 && <div className="space-y-2">{monitoring.byTool.map((r) => <div key={r.toolId} className="flex justify-between text-[13px] border-b border-[var(--color-line)] pb-2"><span>{tools.find((t) => t.id === r.toolId)?.name || r.toolId}</span><b>{r.count}</b></div>)}</div>}</div>}
      </Modal>
    </div>
  );
}
