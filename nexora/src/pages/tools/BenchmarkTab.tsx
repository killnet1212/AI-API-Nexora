import { useEffect, useState } from 'react';
import { Gauge, Play, RefreshCw, CheckCircle2, XCircle } from 'lucide-react';
import { apiGet, apiSend } from '../../lib/api';
import { fetchModels } from '../../components/chat/ModelPicker';
import { useUi } from '../../lib/store';

interface BenchRow {
  i: number;
  ok: boolean;
  ms: number;
  tokensOut?: number;
  tokensIn?: number;
  chars?: number;
  sample?: string;
  error?: string;
}

export default function BenchmarkTab() {
  const toast = useUi((s) => s.toast);
  const [connected, setConnected] = useState<{ providerId: string; name: string; models: string[] }[]>([]);
  const [model, setModel] = useState('');
  const [prompt, setPrompt] = useState('Ответь одним словом: ок');
  const [runs, setRuns] = useState(3);
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<{ rows: BenchRow[]; avgMs: number | null; avgTokPerSec: number | null } | null>(null);

  useEffect(() => {
    fetchModels().then((r) => {
      setConnected(r.connected);
      const first = r.connected.find((c) => c.models.length);
      if (first) setModel(first.models[0]);
    }).catch(() => undefined);
  }, []);

  const run = async () => {
    if (!model) return toast('Сначала подключите провайдера и выберите модель', 'error');
    setBusy(true);
    setResult(null);
    try {
      const r = await apiSend<any>('/api/benchmark', 'POST', { model, prompt, runs });
      setResult(r);
      if (!r.rows.some((x: BenchRow) => x.ok)) toast('Все попытки завершились ошибкой', 'error');
    } catch (e: any) {
      toast(e.message, 'error');
    } finally {
      setBusy(false);
    }
  };

  const oks = result?.rows.filter((r) => r.ok) || [];

  return (
    <div className="nx-fade-in max-w-[900px]">
      <div className="mb-4">
        <h2 className="text-[19px] font-bold flex items-center gap-2.5">
          <Gauge size={19} className="text-[var(--accent)]" /> Проверка качества и Benchmark
        </h2>
        <p className="text-[13px] text-[var(--color-ink-2)] mt-0.5">
          Реальные вызовы API: задержка, скорость генерации и содержательность ответов
        </p>
      </div>

      <div className="nx-card p-5 mb-5">
        <div className="grid md:grid-cols-[1fr_140px] gap-3 mb-3">
          <label className="block">
            <span className="block text-[12.5px] text-[var(--color-ink-2)] mb-1.5">Модель</span>
            <select className="nx-input font-mono" value={model} onChange={(e) => setModel(e.target.value)}>
              <option value="" style={{ background: '#141417' }}>— выберите подключённую модель —</option>
              {connected.map((c) =>
                c.models.map((m) => (
                  <option key={`${c.providerId}:${m}`} value={m} style={{ background: '#141417' }}>
                    {c.name} · {m}
                  </option>
                )),
              )}
            </select>
          </label>
          <label className="block">
            <span className="block text-[12.5px] text-[var(--color-ink-2)] mb-1.5">Попыток</span>
            <select className="nx-input" value={runs} onChange={(e) => setRuns(Number(e.target.value))}>
              {[1, 3, 5, 8].map((n) => (
                <option key={n} value={n} style={{ background: '#141417' }}>
                  {n}
                </option>
              ))}
            </select>
          </label>
        </div>
        <label className="block mb-4">
          <span className="block text-[12.5px] text-[var(--color-ink-2)] mb-1.5">Промпт теста</span>
          <input className="nx-input" value={prompt} onChange={(e) => setPrompt(e.target.value)} />
        </label>
        <button className="nx-btn nx-btn-primary" onClick={run} disabled={busy}>
          {busy ? <RefreshCw size={15} className="animate-spin" /> : <Play size={15} />}
          {busy ? 'Выполняется замер...' : 'Запустить тест'}
        </button>
        {!connected.length && (
          <div className="mt-3 text-[12.5px] text-[var(--color-ink-3)]">
            Нет подключённых провайдеров — добавьте ключ в API Manager.
          </div>
        )}
      </div>

      {result && (
        <div className="nx-card overflow-hidden nx-fade-in">
          <div className="grid grid-cols-3 gap-4 px-5 py-4 border-b border-[var(--color-line)]">
            <div>
              <div className="text-[21px] font-extrabold">{result.avgMs != null ? `${result.avgMs} мс` : '—'}</div>
              <div className="text-[12.5px] text-[var(--color-ink-2)]">Средняя задержка</div>
            </div>
            <div>
              <div className="text-[21px] font-extrabold">{result.avgTokPerSec ?? '—'}</div>
              <div className="text-[12.5px] text-[var(--color-ink-2)]">Токенов/сек (средн.)</div>
            </div>
            <div>
              <div className="text-[21px] font-extrabold">
                {oks.length}/{result.rows.length}
              </div>
              <div className="text-[12.5px] text-[var(--color-ink-2)]">Успешных попыток</div>
            </div>
          </div>
          <div className="divide-y divide-[var(--color-line)]">
            {result.rows.map((r) => (
              <div key={r.i} className="grid grid-cols-[50px_90px_1fr_100px] gap-3 px-5 py-3 text-[13px] items-center">
                <span className="text-[var(--color-ink-3)]">#{r.i}</span>
                <span className="flex items-center gap-1.5" style={{ color: r.ok ? 'var(--color-ok)' : 'var(--color-err)' }}>
                  {r.ok ? <CheckCircle2 size={14} /> : <XCircle size={14} />} {r.ok ? 'ok' : 'ошибка'}
                </span>
                <span className="truncate text-[var(--color-ink-2)]">
                  {r.ok ? r.sample : r.error}
                </span>
                <span className="text-right font-mono text-[12.5px]">
                  {r.ms} мс{r.ok && r.tokensOut ? ` · ${r.tokensOut} ток.` : ''}
                </span>
              </div>
            ))}
          </div>
          <div className="px-5 py-3 text-[12px] text-[var(--color-ink-3)] border-t border-[var(--color-line)]">
            Замеры выполнены боевыми запросами к провайдеру; показатели зависят от сети и нагрузки провайдера.
          </div>
        </div>
      )}
    </div>
  );
}
