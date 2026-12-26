import { useCallback, useEffect, useState } from 'react';
import { RefreshCw, Newspaper, ExternalLink, AlertTriangle } from 'lucide-react';
import { apiGet } from '../../lib/api';
import type { NewsItem } from '../../lib/types';

function NewsCard({ n }: { n: NewsItem }) {
  const [broken, setBroken] = useState(false);
  const proxied = n.image ? `/api/news/image?u=${encodeURIComponent(n.image)}` : '';
  const hasImage = !!proxied && !broken;
  return (
    <a
      href={n.url}
      target="_blank"
      rel="noreferrer"
      className="nx-card nx-card-hover p-3 flex items-stretch gap-4 block"
    >
      <div
        className="w-[132px] flex-none self-stretch rounded-xl overflow-hidden relative grid place-items-center text-[var(--accent)]"
        style={{
          background: hasImage
            ? undefined
            : 'linear-gradient(135deg, rgba(255,138,30,0.16), rgba(255,154,46,0.05))',
          minHeight: 108,
        }}
      >
        {hasImage ? (
          <img
            src={proxied}
            alt=""
            loading="lazy"
            className="absolute inset-0 w-full h-full object-cover"
            onError={() => setBroken(true)}
          />
        ) : (
          <Newspaper size={30} className="opacity-60" />
        )}
      </div>
      <div className="min-w-0 flex-1 py-1">
        <div className="text-[14.5px] font-semibold leading-snug hover:text-[var(--accent)] transition-colors">
          {n.title}
        </div>
        {n.summary && (
          <div className="text-[13px] text-[var(--color-ink-2)] mt-1.5 line-clamp-2 leading-snug">{n.summary}</div>
        )}
        <div className="flex items-center gap-3 mt-2.5 text-[12px] text-[var(--color-ink-3)]">
          <span className="nx-badge bg-[rgba(255,138,30,0.12)] text-[var(--accent)]">{n.source}</span>
          <span>{new Date(n.ts).toLocaleString('ru', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}</span>
        </div>
      </div>
      <ExternalLink size={16} className="text-[var(--color-ink-3)] flex-none mt-2" />
    </a>
  );
}

export default function NewsTab() {
  const [items, setItems] = useState<NewsItem[]>([]);
  const [errors, setErrors] = useState<string[]>([]);
  const [cached, setCached] = useState(false);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const r = await apiGet<{ items: NewsItem[]; cached: boolean; errors: string[] }>('/api/news');
      setItems(r.items);
      setErrors(r.errors || []);
      setCached(r.cached);
    } catch (e: any) {
      setErrors([`Сервер новостей недоступен: ${e.message}`]);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  return (
    <div className="nx-fade-in max-w-[980px]">
      <div className="flex items-center justify-between mb-4">
        <div>
          <h2 className="text-[19px] font-bold flex items-center gap-2.5">
            <Newspaper size={19} className="text-[var(--accent)]" /> Новости AI
          </h2>
          <p className="text-[13px] text-[var(--color-ink-2)] mt-0.5">
            Реальные RSS-ленты: Hacker News, TechCrunch, Google AI, OpenAI, Ars Technica
            {cached ? ' · кэш 15 мин' : ''}
          </p>
        </div>
        <button className="nx-btn" onClick={load} disabled={loading}>
          <RefreshCw size={15} className={loading ? 'animate-spin' : ''} /> Обновить
        </button>
      </div>

      {errors.length > 0 && items.length === 0 && !loading && (
        <div
          className="nx-card p-6 flex items-start gap-3 text-[13.5px]"
          style={{ border: '1px solid rgba(245,158,11,0.4)', background: 'rgba(245,158,11,0.07)' }}
        >
          <AlertTriangle size={18} className="text-[var(--warn)] flex-none mt-0.5" />
          <div>
            <div className="font-semibold mb-1">Не удалось получить новости</div>
            <div className="text-[var(--color-ink-2)]">
              Источники недоступны из песочницы или блокируются сетью. Повторите позже — вот детали:
            </div>
            <ul className="mt-2 space-y-1 text-[12.5px] text-[var(--color-ink-3)]">
              {errors.map((e) => (
                <li key={e}>• {e}</li>
              ))}
            </ul>
          </div>
        </div>
      )}

      {loading && (
        <div className="space-y-3">
          {Array.from({ length: 5 }).map((_, i) => (
            <div key={i} className="nx-card h-[92px] nx-shimmer" />
          ))}
        </div>
      )}

      <div className="space-y-3">
        {items.map((n, i) => (
          <NewsCard key={n.url + i} n={n} />
        ))}
      </div>

      {errors.length > 0 && items.length > 0 && (
        <div className="mt-4 text-[12.5px] text-[var(--color-ink-3)]">
          Часть источников недоступна: {errors.join(' · ')}
        </div>
      )}
    </div>
  );
}
